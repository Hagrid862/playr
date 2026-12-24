import {
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  PlaybackState,
  PlaybackStatePayload,
  PlaybackStatePayloadSchema,
  PlaybackStateSchema,
  type PlaybackTrack,
} from '@repo/contracts';
import { Redis } from 'ioredis';
import { PLAYBACK_REDIS } from '../utils/playback-redis.constants';
import { ListenHistoryService } from '../../listen-history/services/listen-history.service';

const ATOMIC_SET_MAX_ATTEMPTS = 8;

const PLAYBACK_STATE_DEFAULT: Pick<
  PlaybackStatePayload,
  | 'devices'
  | 'isPlaying'
  | 'currentTime'
  | 'volume'
  | 'repeatMode'
  | 'shuffle'
  | 'favorited'
  | 'inLibrary'
  | 'queue'
  | 'history'
  | 'activeDeviceId'
> = {
  devices: [],
  isPlaying: false,
  currentTime: 0,
  volume: 0.8,
  repeatMode: 'off',
  shuffle: false,
  favorited: 'not-set',
  inLibrary: false,
  queue: [],
  history: [],
  activeDeviceId: null,
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export type PurgeDeletedLibraryTrackResult =
  | { kind: 'unchanged' }
  | { kind: 'updated'; state: PlaybackState }
  | { kind: 'removed' };

@Injectable()
export class PlaybackStatePersistenceService {
  private readonly logger = new Logger(PlaybackStatePersistenceService.name);

  constructor(
    @Inject(PLAYBACK_REDIS) private readonly redis: Redis,
    private readonly listenHistoryService: ListenHistoryService,
  ) {}

  /**
   * First write only: key must be absent. Merges defaults + partial payload, version 1.
   */
  async createIfAbsent(
    userId: string,
    partial: Partial<PlaybackStatePayload> & Pick<PlaybackStatePayload, 'trackData'>,
  ): Promise<PlaybackState> {
    const mergedPayload = PlaybackStatePayloadSchema.parse({
      ...PLAYBACK_STATE_DEFAULT,
      ...partial,
      userId,
    });

    const key = `state:${userId}`;
    for (let attempt = 0; attempt < ATOMIC_SET_MAX_ATTEMPTS; attempt++) {
      const conn = await this.redis.duplicate();

      const firstState: PlaybackState = {
        ...mergedPayload,
        version: 1,
        updatedAt: new Date().toISOString(),
      };

      try {
        try {
          await conn.watch(key);
        } catch (error) {
          this.logger.error(`Redis WATCH failed: ${String(error)}`);
          throw new InternalServerErrorException('Failed to create playback state.');
        }

        let raw: string | null;
        try {
          raw = await conn.get(key);
        } catch (error) {
          this.logger.error(`Redis GET failed: ${String(error)}`);
          throw new InternalServerErrorException('Failed to create playback state.');
        }

        if (raw) {
          await conn.unwatch();
          throw new ConflictException('Playback state already exists for this user.');
        }

        let execResult: [error: Error | null, result: unknown][] | null;
        try {
          execResult = await conn.multi().set(key, JSON.stringify(firstState)).exec();
        } catch (error) {
          await conn.unwatch();
          this.logger.error(`Redis MULTI/EXEC failed: ${String(error)}`);
          throw new InternalServerErrorException('Failed to create playback state.');
        }

        if (execResult === null || execResult.some(([error]) => error !== null)) {
          if (execResult !== null) {
            const firstError = execResult.find(([error]) => error !== null)?.[0];
            this.logger.error(`Redis command failed in transaction: ${String(firstError)}`);
            await conn.unwatch();
          }

          const base = Math.min(10 * 2 ** attempt, 1000);
          const jitter = Math.floor(Math.random() * Math.min(base, 50));
          await sleep(base + jitter);
          continue;
        }

        if (firstState.isPlaying && firstState.trackData?.trackId) {
          this.listenHistoryService
            .recordListen(userId, firstState.trackData.trackId, true)
            .catch((err) => {
              this.logger.error(`Failed to record listen history: ${err.message}`, err.stack);
            });
        }

        return firstState;
      } finally {
        await conn.quit();
      }
    }

    throw new ServiceUnavailableException(
      'Playback state could not be created due to concurrent updates; please retry.',
    );
  }

  /**
   * Key must exist. Merges into current doc, bumps version + updatedAt.
   */
  async applyMutation(
    userId: string,
    expectedVersion: number,
    merge: (
      current: PlaybackState,
    ) =>
      | Omit<PlaybackState, 'version' | 'updatedAt'>
      | PlaybackState
      | Promise<Omit<PlaybackState, 'version' | 'updatedAt'> | PlaybackState>,
  ): Promise<PlaybackState> {
    const key = `state:${userId}`;
    for (let attempt = 0; attempt < ATOMIC_SET_MAX_ATTEMPTS; attempt++) {
      const conn = await this.redis.duplicate();
      try {
        try {
          await conn.watch(key);
        } catch (error) {
          await conn.unwatch();
          this.logger.error(`Redis WATCH failed: ${String(error)}`);
          throw new InternalServerErrorException('Failed to update playback state.');
        }

        let raw: string | null;
        try {
          raw = await conn.get(key);
        } catch (error) {
          this.logger.error(`Redis GET failed: ${String(error)}`);
          throw new InternalServerErrorException('Failed to update playback state.');
        }

        if (!raw) {
          await conn.unwatch();
          this.logger.error('Playback state not found for user');
          throw new NotFoundException('Playback state not found');
        }

        let parsed: PlaybackState;
        try {
          parsed = PlaybackStateSchema.parse(JSON.parse(raw));
        } catch {
          await conn.unwatch();
          this.logger.error('Failed to parse playback state.');
          throw new InternalServerErrorException('Failed to parse playback state.');
        }

        if (parsed.version !== expectedVersion) {
          await conn.unwatch();
          this.logger.error('Expected version mismatch.');
          throw new ConflictException('Expected version mismatch.');
        }

        let merged: Omit<PlaybackState, 'version' | 'updatedAt'> | PlaybackState;
        try {
          merged = await Promise.resolve(merge(parsed));
        } catch (error) {
          await conn.unwatch();
          throw error;
        }

        const next: PlaybackState = {
          ...parsed,
          ...merged,
          version: parsed.version + 1,
          updatedAt: new Date().toISOString(),
        };

        let execResult: [error: Error | null, result: unknown][] | null;
        try {
          execResult = await conn.multi().set(key, JSON.stringify(next)).exec();
        } catch (error) {
          await conn.unwatch();
          this.logger.error(`Redis MULTI/EXEC failed: ${String(error)}`);
          throw new InternalServerErrorException('Failed to update playback state.');
        }

        if (execResult === null || execResult.some(([error]) => error !== null)) {
          if (execResult !== null) {
            const firstError = execResult.find(([error]) => error !== null)?.[0];
            this.logger.error(`Redis command failed in transaction: ${String(firstError)}`);
            await conn.unwatch();
          }

          const base = Math.min(10 * 2 ** attempt, 1000);
          const jitter = Math.floor(Math.random() * Math.min(base, 50));
          await sleep(base + jitter);
          continue;
        }

        const becamePlaying = next.isPlaying && !parsed.isPlaying;
        const trackChangedWhilePlaying =
          next.isPlaying &&
          parsed.isPlaying &&
          next.trackData?.trackId !== parsed.trackData?.trackId;

        if (next.trackData?.trackId) {
          const isSameTrack = next.trackData.trackId === parsed.trackData?.trackId;
          const isWithinStartThreshold = next.currentTime <= 5;

          // A repeat/restart is when the song is playing, remains the same track, but jumps back to the start from further in
          const isRepeat =
            next.isPlaying &&
            parsed.isPlaying &&
            isSameTrack &&
            isWithinStartThreshold &&
            parsed.currentTime > 5;

          let shouldRecord = trackChangedWhilePlaying || isRepeat;

          if (becamePlaying) {
            const isWithinDriftWindow = Math.abs(next.currentTime - parsed.currentTime) <= 5;

            // A resume is when it is the same track, NOT in the first 5 seconds, and within the 5s drift window
            const isResume = isSameTrack && !isWithinStartThreshold && isWithinDriftWindow;

            if (!isResume) {
              shouldRecord = true;
            }
          }

          if (shouldRecord) {
            this.listenHistoryService
              .recordListen(userId, next.trackData.trackId, true)
              .catch((err) => {
                this.logger.error(`Failed to record listen history: ${err.message}`, err.stack);
              });
          }
        }

        return next;
      } finally {
        await conn.quit();
      }
    }

    throw new ServiceUnavailableException(
      'Playback state could not be saved due to concurrent updates; please retry.',
    );
  }

  /**
   * If the disconnected device is the active output, clear `activeDeviceId` and pause.
   * Returns the new state when a write occurred, otherwise `null`.
   */
  async pauseAndClearActiveIfDeviceMatches(
    userId: string,
    disconnectedDeviceId: string,
  ): Promise<PlaybackState | null> {
    const key = `state:${userId}`;
    for (let attempt = 0; attempt < ATOMIC_SET_MAX_ATTEMPTS; attempt++) {
      const conn = await this.redis.duplicate();
      try {
        try {
          await conn.watch(key);
        } catch (error) {
          this.logger.error(`Redis WATCH failed: ${String(error)}`);
          throw new InternalServerErrorException('Failed to update playback state.');
        }

        let raw: string | null;
        try {
          raw = await conn.get(key);
        } catch (error) {
          this.logger.error(`Redis GET failed: ${String(error)}`);
          throw new InternalServerErrorException('Failed to update playback state.');
        }

        if (!raw) {
          await conn.unwatch();
          return null;
        }

        let parsed: PlaybackState;
        try {
          parsed = PlaybackStateSchema.parse(JSON.parse(raw));
        } catch {
          await conn.unwatch();
          this.logger.error('Failed to parse playback state.');
          throw new InternalServerErrorException('Failed to parse playback state.');
        }

        if (parsed.activeDeviceId !== disconnectedDeviceId) {
          await conn.unwatch();
          return null;
        }

        const next: PlaybackState = {
          ...parsed,
          activeDeviceId: null,
          isPlaying: false,
          version: parsed.version + 1,
          updatedAt: new Date().toISOString(),
        };

        let execResult: [error: Error | null, result: unknown][] | null;
        try {
          execResult = await conn.multi().set(key, JSON.stringify(next)).exec();
        } catch (error) {
          await conn.unwatch();
          this.logger.error(`Redis MULTI/EXEC failed: ${String(error)}`);
          throw new InternalServerErrorException('Failed to update playback state.');
        }

        if (execResult === null || execResult.some(([error]) => error !== null)) {
          if (execResult !== null) {
            const firstError = execResult.find(([error]) => error !== null)?.[0];
            this.logger.error(`Redis command failed in transaction: ${String(firstError)}`);
            await conn.unwatch();
          }

          const base = Math.min(10 * 2 ** attempt, 1000);
          const jitter = Math.floor(Math.random() * Math.min(base, 50));
          await sleep(base + jitter);
          continue;
        }

        return next;
      } finally {
        await conn.quit();
      }
    }

    throw new ServiceUnavailableException(
      'Playback state could not be saved due to concurrent updates; please retry.',
    );
  }

  /**
   * Removes references to a soft-deleted library track from persisted playback state.
   */
  async purgeDeletedLibraryTrack(
    userId: string,
    deletedTrackId: string,
  ): Promise<PurgeDeletedLibraryTrackResult> {
    return this.purgeDeletedLibraryTracks(userId, [deletedTrackId]);
  }

  /** Same, for several tracks at once, so that devices get one new state. */
  async purgeDeletedLibraryTracks(
    userId: string,
    deletedTrackIds: string[],
  ): Promise<PurgeDeletedLibraryTrackResult> {
    const key = `state:${userId}`;
    const deleted = new Set(deletedTrackIds);
    const matches = (track: PlaybackTrack) =>
      deleted.has(track.id) || (track.trackId !== undefined && deleted.has(track.trackId));

    for (let attempt = 0; attempt < ATOMIC_SET_MAX_ATTEMPTS; attempt++) {
      const conn = await this.redis.duplicate();
      try {
        try {
          await conn.watch(key);
        } catch (error) {
          this.logger.error(`Redis WATCH failed: ${String(error)}`);
          throw new InternalServerErrorException('Failed to update playback state.');
        }

        let raw: string | null;
        try {
          raw = await conn.get(key);
        } catch (error) {
          this.logger.error(`Redis GET failed: ${String(error)}`);
          throw new InternalServerErrorException('Failed to update playback state.');
        }

        if (!raw) {
          await conn.unwatch();
          return { kind: 'unchanged' };
        }

        let parsed: PlaybackState;
        try {
          parsed = PlaybackStateSchema.parse(JSON.parse(raw));
        } catch {
          await conn.unwatch();
          this.logger.error('Failed to parse playback state.');
          throw new InternalServerErrorException('Failed to parse playback state.');
        }

        const queue = parsed.queue
          .filter((q) => !matches(q.track))
          .map((q, i) => ({ ...q, position: i }));
        const history = parsed.history
          .filter((q) => !matches(q.track))
          .map((q, i) => ({ ...q, position: i }));

        const currentMatches = matches(parsed.trackData);
        const nothingFiltered =
          queue.length === parsed.queue.length && history.length === parsed.history.length;
        if (!currentMatches && nothingFiltered) {
          await conn.unwatch();
          return { kind: 'unchanged' };
        }

        if (currentMatches && queue.length === 0) {
          let execResult: [error: Error | null, result: unknown][] | null;
          try {
            execResult = await conn.multi().del(key).exec();
          } catch (error) {
            await conn.unwatch();
            this.logger.error(`Redis MULTI/EXEC failed: ${String(error)}`);
            throw new InternalServerErrorException('Failed to update playback state.');
          }

          if (execResult === null || execResult.some(([error]) => error !== null)) {
            if (execResult !== null) {
              const firstError = execResult.find(([error]) => error !== null)?.[0];
              this.logger.error(`Redis command failed in transaction: ${String(firstError)}`);
              await conn.unwatch();
            }

            const base = Math.min(10 * 2 ** attempt, 1000);
            const jitter = Math.floor(Math.random() * Math.min(base, 50));
            await sleep(base + jitter);
            continue;
          }

          return { kind: 'removed' };
        }

        let trackData = parsed.trackData;
        let currentTime = parsed.currentTime;
        let isPlaying = parsed.isPlaying;
        let nextQueue = queue;
        if (currentMatches) {
          trackData = queue[0]!.track;
          nextQueue = queue.slice(1).map((q, i) => ({ ...q, position: i }));
          currentTime = 0;
          isPlaying = false;
        }

        const next: PlaybackState = {
          ...parsed,
          trackData,
          queue: nextQueue,
          history,
          currentTime,
          isPlaying,
          version: parsed.version + 1,
          updatedAt: new Date().toISOString(),
        };

        let execResult: [error: Error | null, result: unknown][] | null;
        try {
          execResult = await conn.multi().set(key, JSON.stringify(next)).exec();
        } catch (error) {
          await conn.unwatch();
          this.logger.error(`Redis MULTI/EXEC failed: ${String(error)}`);
          throw new InternalServerErrorException('Failed to update playback state.');
        }

        if (execResult === null || execResult.some(([error]) => error !== null)) {
          if (execResult !== null) {
            const firstError = execResult.find(([error]) => error !== null)?.[0];
            this.logger.error(`Redis command failed in transaction: ${String(firstError)}`);
            await conn.unwatch();
          }

          const base = Math.min(10 * 2 ** attempt, 1000);
          const jitter = Math.floor(Math.random() * Math.min(base, 50));
          await sleep(base + jitter);
          continue;
        }

        return { kind: 'updated', state: next };
      } finally {
        await conn.quit();
      }
    }

    throw new ServiceUnavailableException(
      'Playback state could not be saved due to concurrent updates; please retry.',
    );
  }
}
