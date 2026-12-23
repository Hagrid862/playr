import {
  getTrackOwnerUserId,
  LOSSLESS_FORMATS,
} from '@/features/audio-processing/audio-processing.constants';
import { AudioFileRepository } from '@/shared/repositories/audio-file.repository';
import { TrackRepository } from '@/shared/repositories/track.repository';
import { UnitOfWorkService } from '@/shared/services/unit-of-work.service';
import { LibraryStorageQuotaService } from '@/shared/services/library-storage-quota.service';
import { StorageService } from '@/shared/services/storage.service';
import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { AudioFileSchema, ZodAudioFileInfer } from '@repo/contracts';
import { AudioFile, AudioFormat, FileBucket, ProcessingStatus } from '@repo/db';
import { Queue } from 'bullmq';
import { createHash, randomUUID } from 'node:crypto';
import { BulkUploadTrackAudioCommand } from '../impl/bulk-upload-track-audio.command';

const AUDIO_MIME_TYPES =
  /(audio\/mpeg|audio\/wav|audio\/flac|audio\/ogg|audio\/opus|audio\/aac|audio\/mp4|audio\/x-wav|audio\/x-flac)/;
const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB

@CommandHandler(BulkUploadTrackAudioCommand)
export class BulkUploadTrackAudioHandler implements ICommandHandler<BulkUploadTrackAudioCommand> {
  private readonly logger = new Logger(BulkUploadTrackAudioHandler.name);

  constructor(
    private readonly trackRepository: TrackRepository,
    private readonly audioFileRepository: AudioFileRepository,
    private readonly storageService: StorageService,
    private readonly storageQuotaService: LibraryStorageQuotaService,
    private readonly unitOfWork: UnitOfWorkService,
    @InjectQueue('audio-processing')
    private readonly processingQueue: Queue,
  ) {}

  async execute(
    command: BulkUploadTrackAudioCommand,
  ): Promise<{ audioFiles: ZodAudioFileInfer[] }> {
    const { albumId, trackIds, files, userId } = command;

    if (trackIds.length !== files.length) {
      throw new BadRequestException(
        `trackIds count (${trackIds.length}) must match files count (${files.length})`,
      );
    }

    if (trackIds.length === 0) {
      throw new BadRequestException('At least one file and track ID is required');
    }

    if (trackIds.length > 50) {
      throw new BadRequestException('Maximum 50 files per bulk upload');
    }

    for (let i = 0; i < files.length; i++) {
      this.validateFile(files[i], i);
    }

    const tracks = await Promise.all(
      trackIds.map((trackId) =>
        this.trackRepository.getById(trackId, {
          include: { access: true, audioFiles: { where: { isOriginal: true } } },
        }),
      ),
    );

    const hashes = files.map((file) => createHash('sha256').update(file.buffer).digest('hex'));
    const additionalBytesByOwner = new Map<string, number>();
    // Originals that an earlier, interrupted attempt already stored.
    const storedByIndex = new Map<number, AudioFile>();

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const trackId = trackIds[i];
      const track = tracks[i];

      if (!track) {
        throw new NotFoundException(`Track ${trackId} not found`);
      }

      const trackWithRelations = track as unknown as {
        albumId?: string;
        access?: { userId: string; role: string }[];
        audioFiles?: AudioFile[];
        sourceSha256?: string | null;
      };

      if (trackWithRelations.albumId !== albumId) {
        throw new BadRequestException(`Track ${trackId} does not belong to album ${albumId}`);
      }

      const hasAccess = trackWithRelations.access?.some(
        (a) => a.userId === userId && (a.role === 'owner' || a.role === 'editor'),
      );

      if (!hasAccess) {
        throw new ForbiddenException(
          `You do not have permission to upload audio for track ${trackId}`,
        );
      }

      const ownerUserId = getTrackOwnerUserId(trackWithRelations.access);
      if (!ownerUserId) {
        throw new ForbiddenException(`Track ${trackId} has no owner`);
      }

      const stored = this.findStored(trackId, trackWithRelations.audioFiles ?? [], hashes[i]);
      if (stored) {
        storedByIndex.set(i, stored);
        continue;
      }
      // Accepting other bytes would make a retry with the right file look like a new track.
      if (trackWithRelations.sourceSha256 && trackWithRelations.sourceSha256 !== hashes[i]) {
        throw new ConflictException(`Track ${trackId} was created for a different audio file`);
      }

      const format = this.mapMimeTypeToAudioFormat(file.mimetype, file.originalname);
      const isLossless = LOSSLESS_FORMATS.includes(
        format.toLowerCase() as (typeof LOSSLESS_FORMATS)[number],
      );
      const additionalBytes =
        file.size + this.storageQuotaService.estimateReservedProcessedBytes(file.size, isLossless);

      additionalBytesByOwner.set(
        ownerUserId,
        (additionalBytesByOwner.get(ownerUserId) ?? 0) + additionalBytes,
      );
    }

    for (const [ownerUserId, additionalBytes] of additionalBytesByOwner) {
      await this.storageQuotaService.assertCanAddBytes(ownerUserId, additionalBytes);
    }

    const audioFiles: ZodAudioFileInfer[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const trackId = trackIds[i];

      const stored = storedByIndex.get(i);
      if (stored) {
        const resumed = await this.ensureProcessing(stored, file, trackId, userId);
        audioFiles.push(this.parseAudioFile(resumed, i));
        continue;
      }

      const format = this.mapMimeTypeToAudioFormat(file.mimetype, file.originalname);
      const fileExtension = file.originalname.split('.').pop();
      // Unique per request: a request that loses the race below deletes its own object.
      const key = `tracks/${trackId}/originals/${randomUUID()}.${fileExtension}`;

      const { url } = await this.storageService.uploadFile(file.buffer, FileBucket.private, key, {
        contentType: file.mimetype,
      });

      // The check above ran before the upload, so another request may have stored it since.
      let outcome: { audioFile: AudioFile; isNew: boolean };
      try {
        outcome = await this.unitOfWork.runInTransaction(async () => {
          await this.unitOfWork.lock('track-audio', trackId);
          const originals = (await this.audioFileRepository.listByTrackId(trackId)).filter(
            (audio) => audio.isOriginal,
          );
          const winner = this.findStored(trackId, originals, hashes[i]);
          if (winner) return { audioFile: winner, isNew: false };

          const created = await this.audioFileRepository.create({
            track: { connect: { id: trackId } },
            bucket: FileBucket.private,
            key,
            url,
            mimeType: file.mimetype,
            size: file.size,
            format,
            isOriginal: true,
            contentSha256: hashes[i],
            status: ProcessingStatus.pending,
            quality: 'original',
          });
          return { audioFile: created, isNew: true };
        });
      } catch (error) {
        await this.discardObject(key);
        throw error;
      }
      let { audioFile } = outcome;

      if (outcome.isNew) {
        await this.reconcileJob(audioFile.id, trackId, userId);
      } else {
        await this.discardObject(key);
        // The request that stored it may have failed to queue it.
        audioFile = await this.ensureProcessing(audioFile, file, trackId, userId);
      }

      audioFiles.push(this.parseAudioFile(audioFile, i));
    }

    return { audioFiles };
  }

  /**
   * The original holding these bytes, if the track has it. A track that has other audio
   * is refused: keeping the old recording while reporting success would lose the new one.
   */
  private findStored(trackId: string, audioFiles: AudioFile[], sha256: string) {
    const originals = audioFiles.filter((audio) => audio.isOriginal);
    const stored = originals.find((audio) => audio.contentSha256 === sha256);
    if (!stored && originals.length > 0) {
      throw new ConflictException(`Track ${trackId} already has a different audio file`);
    }
    return stored;
  }

  /** Makes sure a stored original is, or will be, processed. */
  private async ensureProcessing(
    stored: AudioFile,
    file: Express.Multer.File,
    trackId: string,
    userId: string,
  ): Promise<AudioFile> {
    if (stored.status === ProcessingStatus.complete) return stored;

    // The failure may have been a lost object. These are the same bytes, and they are
    // restored before the lock, which should not be held for as long as an upload takes.
    if (stored.status === ProcessingStatus.failed) {
      await this.storageService.uploadFile(file.buffer, FileBucket.private, stored.key, {
        contentType: stored.mimeType,
      });
    }

    const current = await this.unitOfWork.runInTransaction(async () => {
      await this.unitOfWork.lock('track-audio', trackId);
      const row = await this.audioFileRepository.getById(stored.id);
      if (row?.status === ProcessingStatus.failed) {
        await this.audioFileRepository.update(row.id, { status: ProcessingStatus.pending });
      }
      return row;
    });
    if (!current || current.status === ProcessingStatus.complete) return current ?? stored;

    await this.reconcileJob(current.id, trackId, userId);
    return { ...current, status: ProcessingStatus.pending };
  }

  /**
   * Brings the queue in line with an unprocessed original. Never called under a database
   * lock: the job id already stops a second job. A failed job stays in the queue under that
   * id, where adding it again does nothing, so it has to be retried.
   */
  private async reconcileJob(audioFileId: string, trackId: string, userId: string) {
    const job = await this.processingQueue.getJob(audioFileId);
    if (!job) {
      await this.queueProcessing(audioFileId, trackId, userId);
      return;
    }

    const state = await job.getState();
    try {
      if (state === 'failed') {
        await job.retry();
      } else if (state === 'completed') {
        await job.remove();
        await this.queueProcessing(audioFileId, trackId, userId);
      }
      // Otherwise the job is waiting, running or due for another attempt.
    } catch (error) {
      // Another request may have moved the job on between the two calls.
      if ((await job.getState()) === state) throw error;
    }
  }

  /** An object nothing refers to is only wasted space; it must not fail the request. */
  private async discardObject(key: string) {
    try {
      await this.storageService.deleteFile(FileBucket.private, key);
    } catch (error) {
      this.logger.warn(`Failed to delete unused upload ${key}`, error);
    }
  }

  private async queueProcessing(audioFileId: string, trackId: string, userId: string) {
    await this.processingQueue.add(
      'process-audio',
      { audioFileId, trackId, userId },
      { jobId: audioFileId },
    );
  }

  private parseAudioFile(audioFile: AudioFile, index: number): ZodAudioFileInfer {
    const parsed = AudioFileSchema.safeParse(audioFile);
    if (!parsed.success) {
      throw new BadRequestException(`Failed to parse audio file at index ${index}`);
    }
    return parsed.data;
  }

  private validateFile(file: Express.Multer.File, index: number): void {
    if (!file?.buffer) {
      throw new BadRequestException(`File at index ${index} is empty or invalid`);
    }
    if (file.size > MAX_FILE_SIZE) {
      throw new BadRequestException(`File at index ${index} exceeds maximum size of 100MB`);
    }
    if (!AUDIO_MIME_TYPES.test(file.mimetype)) {
      throw new BadRequestException(`File at index ${index} has invalid type: ${file.mimetype}`);
    }
  }

  private mapMimeTypeToAudioFormat(mimetype: string, filename: string): AudioFormat {
    const mime = mimetype.toLowerCase();
    if (mime.includes('audio/mpeg') || mime.includes('audio/mp3')) return AudioFormat.mp3;
    if (mime.includes('audio/ogg') || mime.includes('audio/opus')) return AudioFormat.opus;
    if (mime.includes('audio/flac')) return AudioFormat.flac;
    if (mime.includes('audio/wav') || mime.includes('audio/x-wav')) return AudioFormat.wav;
    if (mime.includes('audio/aac') || mime.includes('audio/mp4')) return AudioFormat.aac;

    const ext = filename.split('.').pop()?.toLowerCase();
    switch (ext) {
      case 'mp3':
        return AudioFormat.mp3;
      case 'ogg':
      case 'opus':
        return AudioFormat.opus;
      case 'flac':
        return AudioFormat.flac;
      case 'wav':
        return AudioFormat.wav;
      case 'aac':
      case 'm4a':
        return AudioFormat.aac;
      default:
        return AudioFormat.mp3;
    }
  }
}
