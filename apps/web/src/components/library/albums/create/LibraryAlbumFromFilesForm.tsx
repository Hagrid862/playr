import { FormActions } from '@/components/form/FormActions';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useCreateLibraryAlbum } from '@/hooks/api/library-albums/useCreateLibraryAlbum';
import { useCreateLibraryArtist } from '@/hooks/api/library-artists/useCreateLibraryArtist';
import { useLibraryArtists } from '@/hooks/api/library-artists/useLibraryArtists';
import { useCreateLibraryGenre } from '@/hooks/api/library-genres/useCreateLibraryGenre';
import { useLibraryGenres } from '@/hooks/api/library-genres/useLibraryGenres';
import { getImportFileHashes } from '@/lib/crypto/sha256HexFromBlob';
import { getSessionSignal } from '@/lib/session-boundary';
import { getStorageQuotaErrorToastMessage } from '@/lib/storage-quota-error';
import { useLibraryStore } from '@/stores/library.store';
import type { ZodAlbumInfer, ZodGenreInfer } from '@repo/contracts';
import { CircleNotchIcon, PlusCircleIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ImportStatusPanel } from '../../import-status/ImportStatusPanel';
import { CoverSelectionBanner } from '../../tracks/bulk/CoverSelectionBanner';
import { AlbumImportReportView } from '../import/AlbumImportReportView';
import {
  getAlbumImportMessage,
  useAlbumImport,
  type AlbumImportRequest,
} from '../import/useAlbumImport';
import { AlbumAudioDropCard } from './AlbumAudioDropCard';
import { CreateLibraryArtistNameModal } from './CreateLibraryArtistNameModal';
import { CreateLibraryGenreNameModal } from './CreateLibraryGenreNameModal';
import { LibraryAlbumFromFilesProcessingOverlay } from './LibraryAlbumFromFilesProcessingOverlay';
import { focusFirstInvalidField } from '@/components/auth/focus-first-invalid-field';
import { LibraryAlbumFromFilesTracksSection } from './LibraryAlbumFromFilesTracksSection';
import { LibraryAlbumMetadataSection } from './LibraryAlbumMetadataSection';
import {
  makeLocalPendingArtistId,
  isLocalPendingArtistId,
  normalizeLibraryArtistNameForMatch,
} from './pendingLibraryArtist';
import { isLocalPendingGenreId, makeLocalPendingGenreId } from './pendingLibraryGenre';
import { useLibraryAlbumFromFilesForm } from './useLibraryAlbumFromFilesForm';
import {
  LIBRARY_ALBUM_GENRE_CREATE_VALUE,
  LIBRARY_ALBUM_GENRE_NONE_VALUE,
} from './libraryAlbumGenreConstants';
import {
  LIBRARY_ALBUM_ARTIST_CREATE_VALUE,
  LIBRARY_ALBUM_ARTIST_NONE_VALUE,
} from './libraryAlbumArtistConstants';

export interface LibraryAlbumFromFilesFormProps {
  cancelTo: string;
  initialArtistId?: string;
}

export function LibraryAlbumFromFilesForm({
  cancelTo,
  initialArtistId,
}: LibraryAlbumFromFilesFormProps) {
  const navigate = useNavigate();
  const { libraryId } = useLibraryStore();
  const { isLoading: isLoadingArtists } = useLibraryArtists();
  const artists = useLibraryStore((state) => state.privateArtists);
  const { data: genresResponse, isLoading: isLoadingGenres } = useLibraryGenres({
    page: 1,
    limit: 100,
  });

  const { mutateAsync: createAlbum, isPending: isCreatingAlbum } = useCreateLibraryAlbum();
  const {
    run: runImport,
    begin: beginImport,
    abort: abortImport,
    report,
    status: importStatus,
    redirectIfStillHere,
    isImporting,
    isUploadingCover,
    isUploadingTracks,
  } = useAlbumImport();
  // Kept across attempts: creating either of these twice is rejected by the server.
  const createdArtistIdsRef = useRef(new Map<string, string>());
  const savedAlbumRef = useRef<ZodAlbumInfer | null>(null);
  const { mutateAsync: createLibraryArtist, isPending: isCreatingArtist } =
    useCreateLibraryArtist();
  const { mutateAsync: createLibraryGenre, isPending: isCreatingGenre } = useCreateLibraryGenre();

  const [submitError, setSubmitError] = useState<string | null>(null);
  // The button stays enabled: pressing it says on the fields what is missing.
  const [showErrors, setShowErrors] = useState(false);
  const [createArtistModalOpen, setCreateArtistModalOpen] = useState(false);
  const [createGenreModalOpen, setCreateGenreModalOpen] = useState(false);
  const [pendingGenres, setPendingGenres] = useState<{ id: string; name: string }[]>([]);
  const [activeGenreCreationCallback, setActiveGenreCreationCallback] = useState<
    ((genreId: string) => void) | null
  >(null);

  const {
    formData,
    suggestedArtistName,
    tracks,
    tracksWithCovers,
    coverGroups,
    selectedCoverTrackId,
    setSelectedCoverTrackId,
    setManualAlbumCover,
    removeManualAlbumCover,
    manualAlbumCoverPreviewUrl,
    coverFileForUpload,
    isScanningMetadata,
    isScanningCovers,
    fileInputRef,
    addFiles,
    updateTrack,
    removeTrack,
    clearTracks,
    updateFormData,
    toggleGenreId,
    clearGenreSelection,
    appendGenreId,
    toggleArtistId,
    clearArtistSelection,
    appendArtistId,
    isFormValid,
    pendingArtists,
    setPendingArtists,
  } = useLibraryAlbumFromFilesForm({ initialArtistId });

  useEffect(() => {
    setPendingGenres((prev) => prev.filter((p) => formData.genreIds.includes(p.id)));
  }, [formData.genreIds, setPendingGenres]);

  useEffect(() => {
    setPendingArtists((prev) => prev.filter((p) => formData.artistIds.includes(p.id)));
  }, [formData.artistIds, setPendingArtists]);

  useEffect(() => {
    if (isLoadingArtists) return;
    const raw = suggestedArtistName?.trim();
    if (!raw) return;
    if (formData.artistIds.length > 0) return;

    const sugNorm = normalizeLibraryArtistNameForMatch(raw);
    const matches = artists.filter((a) => normalizeLibraryArtistNameForMatch(a.name) === sugNorm);
    if (matches.length > 1) return;
    if (matches.length === 1) {
      const id = matches[0]?.id;
      if (id) appendArtistId(id);
      return;
    }
    if (pendingArtists.some((p) => normalizeLibraryArtistNameForMatch(p.name) === sugNorm)) {
      return;
    }
    const id = makeLocalPendingArtistId();
    setPendingArtists((prev) => [...prev, { id, name: raw }]);
    appendArtistId(id);
  }, [
    appendArtistId,
    artists,
    formData.artistIds.length,
    isLoadingArtists,
    pendingArtists,
    setPendingArtists,
    suggestedArtistName,
  ]);

  const embeddedCoverPreviewUrl = useMemo(() => {
    if (selectedCoverTrackId == null) return null;
    return tracksWithCovers.find((t) => t.trackId === selectedCoverTrackId)?.previewUrl ?? null;
  }, [selectedCoverTrackId, tracksWithCovers]);

  const coverPreviewUrl = manualAlbumCoverPreviewUrl ?? embeddedCoverPreviewUrl;

  const genres = useMemo<ZodGenreInfer[]>(
    () => genresResponse?.data?.items ?? [],
    [genresResponse],
  );

  const handleArtistSelectionChange = useCallback(
    (value: string) => {
      if (value === LIBRARY_ALBUM_ARTIST_CREATE_VALUE) {
        setCreateArtistModalOpen(true);
        return;
      }
      if (value === LIBRARY_ALBUM_ARTIST_NONE_VALUE) {
        clearArtistSelection();
        return;
      }
      toggleArtistId(value);
    },
    [clearArtistSelection, toggleArtistId],
  );

  const handleConfirmNewArtistName = useCallback(
    (name: string) => {
      const id = makeLocalPendingArtistId();
      setPendingArtists((prev) => [...prev, { id, name }]);
      appendArtistId(id);
    },
    [appendArtistId, setPendingArtists],
  );

  const handleRemoveArtistId = useCallback(
    (id: string) => {
      toggleArtistId(id);
    },
    [toggleArtistId],
  );

  const handleGenreSelectionChange = useCallback(
    (value: string) => {
      if (value === LIBRARY_ALBUM_GENRE_CREATE_VALUE) {
        setCreateGenreModalOpen(true);
        return;
      }
      if (value === LIBRARY_ALBUM_GENRE_NONE_VALUE) {
        clearGenreSelection();
        return;
      }
      toggleGenreId(value);
    },
    [clearGenreSelection, toggleGenreId],
  );

  const handleRequestCreateGenre = useCallback((onCreated: (genreId: string) => void) => {
    setActiveGenreCreationCallback(() => onCreated);
    setCreateGenreModalOpen(true);
  }, []);

  const handleConfirmNewGenreName = useCallback(
    (name: string) => {
      const id = makeLocalPendingGenreId();
      setPendingGenres((prev) => [...prev, { id, name }]);
      if (activeGenreCreationCallback) {
        activeGenreCreationCallback(id);
        setActiveGenreCreationCallback(null);
      } else {
        appendGenreId(id);
      }
    },
    [activeGenreCreationCallback, appendGenreId],
  );

  const handleRemoveGenreId = useCallback(
    (id: string) => {
      toggleGenreId(id);
    },
    [toggleGenreId],
  );

  const handleSelectCover = useCallback(
    (trackId: string | null) => {
      setSelectedCoverTrackId(trackId);
      if (trackId != null) {
        removeManualAlbumCover();
      }
    },
    [setSelectedCoverTrackId, removeManualAlbumCover],
  );

  const handleRemoveCover = useCallback(() => {
    if (manualAlbumCoverPreviewUrl) {
      removeManualAlbumCover();
    } else {
      setSelectedCoverTrackId(null);
    }
  }, [manualAlbumCoverPreviewUrl, removeManualAlbumCover, setSelectedCoverTrackId]);

  // The mutations are not pending yet while files are hashed, so the form tracks the whole submit.
  const [isPreparing, setIsPreparing] = useState(false);
  const isPreparingRef = useRef(false);

  const progressStep = isCreatingArtist
    ? 'Creating artist...'
    : isCreatingGenre
      ? 'Creating genre...'
      : isCreatingAlbum
        ? 'Creating album...'
        : isUploadingCover
          ? 'Uploading cover...'
          : isUploadingTracks
            ? `Uploading ${tracks.length} track${tracks.length !== 1 ? 's' : ''}...`
            : isPreparing
              ? 'Preparing...'
              : null;

  const submitImport = useCallback(
    async (request: AlbumImportRequest) => {
      const session = getSessionSignal();
      const failed = await runImport(request);
      // Logged out or switched account: nothing to say to whoever is here now
      if (session.aborted) return;
      if (failed) {
        toast.error(getAlbumImportMessage(failed));
        return;
      }
      const count = request.tracks.length;
      toast.success(
        count === 0
          ? 'Successfully created album'
          : `Successfully created album and uploaded ${count} track${count !== 1 ? 's' : ''}`,
      );
      setPendingArtists([]);
      setPendingGenres([]);
      redirectIfStillHere(() =>
        navigate({ to: '/app/library/albums/$id', params: { id: request.album.id } }),
      );
    },
    [runImport, navigate, setPendingArtists, redirectIfStillHere],
  );

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setSubmitError(null);
      if (!isFormValid) {
        setShowErrors(true);
        focusFirstInvalidField(e.currentTarget as HTMLFormElement);
        return;
      }
      if (!libraryId || isPreparingRef.current) return;
      isPreparingRef.current = true;
      setIsPreparing(true);
      // Everything below belongs to the account that submitted the form
      const session = getSessionSignal();

      // What follows takes a while too, and the upload is lost if the page is left now
      beginImport({ tracks, cover: coverFileForUpload });

      try {
        const resolvedAlbumArtistIds: string[] = [];
        for (const aid of formData.artistIds) {
          if (isLocalPendingArtistId(aid)) {
            const pending = pendingArtists.find((p) => p.id === aid);
            if (!pending?.name.trim()) {
              throw new Error('Artist name is missing');
            }
            let artistId = createdArtistIdsRef.current.get(aid);
            if (!artistId) {
              const createdArtist = await createLibraryArtist({ name: pending.name.trim() });
              session.throwIfAborted();
              if (!createdArtist.data) {
                throw new Error('Failed to create artist');
              }
              artistId = createdArtist.data.id;
              createdArtistIdsRef.current.set(aid, artistId);
            }
            resolvedAlbumArtistIds.push(artistId);
          } else {
            resolvedAlbumArtistIds.push(aid);
          }
        }

        const resolvedGenreIds: string[] = [];
        for (const gid of formData.genreIds) {
          if (isLocalPendingGenreId(gid)) {
            const pendingGenre = pendingGenres.find((p) => p.id === gid);
            if (!pendingGenre?.name.trim()) {
              throw new Error('Genre name is missing');
            }
            const createdGenre = await createLibraryGenre({ name: pendingGenre.name.trim() });
            session.throwIfAborted();
            if (!createdGenre.data) {
              throw new Error('Failed to create genre');
            }
            resolvedGenreIds.push(createdGenre.data.id);
          } else {
            resolvedGenreIds.push(gid);
          }
        }

        let album = savedAlbumRef.current;
        if (!album) {
          const fileSha256s = await getImportFileHashes(tracks.map((track) => track.file));
          session.throwIfAborted();
          const created = await createAlbum({
            name: formData.name,
            description: formData.description,
            type: formData.type,
            artistIds: resolvedAlbumArtistIds,
            releaseDate: formData.releaseDate,
            genreIds: resolvedGenreIds.length > 0 ? resolvedGenreIds : undefined,
            fileSha256s,
          });
          session.throwIfAborted();
          if (!created.data) throw new Error('Failed to create album');
          album = created.data;
          savedAlbumRef.current = album;
        }

        await submitImport({
          album,
          tracks,
          cover: coverFileForUpload,
          artistIds: resolvedAlbumArtistIds,
          pendingGenres,
        });
      } catch (error) {
        abortImport();
        if (session.aborted) {
          savedAlbumRef.current = null;
          createdArtistIdsRef.current.clear();
          return;
        }
        const message = getStorageQuotaErrorToastMessage(error, 'Failed to create album');
        setSubmitError(message);
        toast.error(message);
      } finally {
        isPreparingRef.current = false;
        setIsPreparing(false);
      }
    },
    [
      isFormValid,
      libraryId,
      formData,
      coverFileForUpload,
      tracks,
      pendingArtists,
      setPendingArtists,
      pendingGenres,
      createLibraryArtist,
      createLibraryGenre,
      createAlbum,
      beginImport,
      abortImport,
      submitImport,
    ],
  );

  const isSubmitting =
    isPreparing || isCreatingArtist || isCreatingGenre || isCreatingAlbum || isImporting;
  const isProcessing = isScanningMetadata || isScanningCovers;
  const processingMessage =
    isScanningMetadata && isScanningCovers
      ? 'Scanning metadata and cover art...'
      : isScanningMetadata
        ? 'Scanning metadata...'
        : 'Scanning tracks for cover art...';

  const submitLabel =
    tracks.length === 0
      ? 'Create album'
      : `Create album & upload ${tracks.length} track${tracks.length !== 1 ? 's' : ''}`;

  // The album exists now, so editing this form would no longer change it.
  if (report) {
    return (
      <AlbumImportReportView
        report={report}
        status={importStatus}
        isRetrying={isImporting}
        onRetry={() => submitImport(report.request)}
      />
    );
  }

  return (
    <div className="relative flex w-full min-w-0 flex-col gap-6 lg:min-h-0 lg:flex-1 lg:flex-col overflow-visible">
      <CreateLibraryArtistNameModal
        open={createArtistModalOpen}
        onOpenChange={setCreateArtistModalOpen}
        pendingArtistNames={pendingArtists.map((p) => p.name)}
        onConfirm={handleConfirmNewArtistName}
      />
      <CreateLibraryGenreNameModal
        open={createGenreModalOpen}
        onOpenChange={setCreateGenreModalOpen}
        pendingGenreNames={pendingGenres.map((p) => p.name)}
        existingGenres={genres.map((g) => ({ id: g.id, name: g.name, slug: g.slug }))}
        onConfirm={handleConfirmNewGenreName}
      />
      {isProcessing && <LibraryAlbumFromFilesProcessingOverlay message={processingMessage} />}

      <form
        onSubmit={handleSubmit}
        className="flex w-full min-w-0 flex-col gap-6 lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-visible"
      >
        <div className="flex w-full min-w-0 flex-col gap-6 lg:min-h-0 lg:flex-1 lg:flex-row lg:items-stretch lg:gap-8 lg:overflow-hidden xl:gap-12 2xl:gap-16">
          <aside className="relative flex w-full shrink-0 flex-col overflow-visible lg:max-h-full lg:min-h-0 lg:w-[min(100%,24rem)] lg:overflow-y-auto lg:overscroll-contain lg:px-3 xl:w-[min(100%,28rem)] 2xl:w-[30rem]">
            <LibraryAlbumMetadataSection
              formData={formData}
              artists={artists}
              isLoadingArtists={isLoadingArtists}
              pendingArtists={pendingArtists}
              coverPreviewUrl={coverPreviewUrl}
              onUpdate={updateFormData}
              onManualCoverFile={setManualAlbumCover}
              onRemoveCover={handleRemoveCover}
              genres={genres}
              pendingGenres={pendingGenres}
              isLoadingGenres={isLoadingGenres}
              onGenreSelectionChange={handleGenreSelectionChange}
              onRemoveGenreId={handleRemoveGenreId}
              onArtistSelectionChange={handleArtistSelectionChange}
              onRemoveArtistId={handleRemoveArtistId}
              nameError={showErrors && !formData.name.trim() ? 'Enter an album title' : undefined}
              artistError={
                showErrors && formData.artistIds.length === 0
                  ? 'Choose at least one artist'
                  : undefined
              }
            />
          </aside>

          <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:min-h-0 lg:border-l lg:border-border/60 lg:pl-8 xl:pl-12 2xl:pl-16">
            <div className="relative flex flex-col gap-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-2 xl:pr-3">
              <Separator className="lg:hidden" />

              {tracks.length > 0 && !isScanningCovers && tracksWithCovers.length > 0 && (
                <CoverSelectionBanner
                  variant="prominent"
                  albumHasCover={!!manualAlbumCoverPreviewUrl}
                  tracksWithCovers={tracksWithCovers}
                  coverGroups={coverGroups}
                  selectedCoverTrackId={selectedCoverTrackId}
                  onSelectCover={handleSelectCover}
                />
              )}

              {tracks.length > 0 && !isScanningCovers && tracksWithCovers.length > 0 && (
                <Separator />
              )}

              <div className="space-y-2">
                <h3 className="heading-group">Audio files</h3>
                <AlbumAudioDropCard
                  fileInputRef={fileInputRef}
                  onAddFiles={addFiles}
                  compact={tracks.length > 0}
                />
              </div>

              {tracks.length > 0 && (
                <>
                  <Separator />

                  <LibraryAlbumFromFilesTracksSection
                    tracks={tracks}
                    genres={genres}
                    pendingGenres={pendingGenres}
                    isLoadingGenres={isLoadingGenres}
                    submitError={submitError}
                    isFormValid={isFormValid}
                    isSubmitting={isSubmitting}
                    isLoadingArtists={isLoadingArtists}
                    progressStep={progressStep}
                    cancelTo={cancelTo}
                    showActions={false}
                    onUpdateTrack={updateTrack}
                    onRemoveTrack={removeTrack}
                    onClearTracks={clearTracks}
                    onRequestCreateGenre={handleRequestCreateGenre}
                    showErrors={showErrors}
                  />
                </>
              )}
            </div>
          </div>
        </div>

        {importStatus ? <ImportStatusPanel status={importStatus} className="shrink-0" /> : null}

        <FormActions>
          <Button asChild variant="secondary" type="button">
            <Link to={cancelTo}>Cancel</Link>
          </Button>
          <Button type="submit" disabled={isSubmitting || isLoadingArtists || isLoadingGenres}>
            {isSubmitting ? (
              <>
                <CircleNotchIcon className="mr-2 h-4 w-4 animate-spin" />
                {progressStep}
              </>
            ) : (
              <>
                {tracks.length === 0 ? (
                  <PlusCircleIcon className="mr-2 h-4 w-4" />
                ) : (
                  <UploadSimpleIcon className="mr-2 h-4 w-4" />
                )}
                {submitLabel}
              </>
            )}
          </Button>
        </FormActions>
      </form>
    </div>
  );
}
