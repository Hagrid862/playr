import { focusFirstInvalidField } from '@/components/auth/focus-first-invalid-field';
import { ResourceLoadError } from '@/components/app/ResourceLoadError';
import { FormActions } from '@/components/form/FormActions';
import { ImportStatusPanel } from '@/components/library/import-status/ImportStatusPanel';
import { AlbumAudioDropCard } from '@/components/library/albums/create/AlbumAudioDropCard';
import { CreateLibraryGenreNameModal } from '@/components/library/albums/create/CreateLibraryGenreNameModal';
import { AlbumImportReportView } from '@/components/library/albums/import/AlbumImportReportView';
import {
  getAlbumImportMessage,
  useAlbumImport,
  type AlbumImportRequest,
} from '@/components/library/albums/import/useAlbumImport';
import { LibraryAlbumFromFilesTracksSection } from '@/components/library/albums/create/LibraryAlbumFromFilesTracksSection';
import { makeLocalPendingGenreId } from '@/components/library/albums/create/pendingLibraryGenre';
import { CoverSelectionBanner } from '@/components/library/tracks/bulk/CoverSelectionBanner';
import { useBulkTrackUpload } from '@/components/library/tracks/bulk/useBulkTrackUpload';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { GlobalDropzone } from '@/components/ui/GlobalDropzone';
import { Separator } from '@/components/ui/separator';
import { useLibraryAlbum } from '@/hooks/api/library-albums/useLibraryAlbum';
import { useLibraryGenres } from '@/hooks/api/library-genres/useLibraryGenres';
import { UNKNOWN_ARTIST_LABEL } from '@/lib/display-constants';
import type { ZodAlbumInfer, ZodGenreInfer } from '@repo/contracts';
import { CircleNotchIcon, DiscIcon, InfoIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';

export const Route = createFileRoute('/app/library/albums/$id/add-content/')({
  component: AddContentPage,
});

function AddContentPage() {
  const { id } = Route.useParams();
  const {
    data: albumResponse,
    isLoading: isAlbumLoading,
    error: albumError,
    refetch: refetchAlbum,
  } = useLibraryAlbum(id);

  if (isAlbumLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <CircleNotchIcon className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // A failed refetch keeps the album and the files already picked on screen
  if (!albumResponse?.data) {
    return (
      <ResourceLoadError
        resource="album"
        error={albumError ?? new Error('The album could not be read.')}
        onRetry={() => void refetchAlbum()}
      />
    );
  }

  return <AddContentTracksWorkspace album={albumResponse.data} />;
}

function AddContentTracksWorkspace({ album }: { album: ZodAlbumInfer }) {
  const navigate = useNavigate();
  const {
    run: runImport,
    report,
    status: importStatus,
    redirectIfStillHere,
    isImporting,
  } = useAlbumImport();

  const { data: genresResponse, isLoading: isLoadingGenres } = useLibraryGenres({
    page: 1,
    limit: 100,
  });
  const genres = useMemo<ZodGenreInfer[]>(
    () => genresResponse?.data?.items ?? [],
    [genresResponse],
  );

  const [submitError, setSubmitError] = useState<string | null>(null);
  // The button stays enabled: pressing it says what is missing.
  const [showErrors, setShowErrors] = useState(false);
  const [pendingGenres, setPendingGenres] = useState<{ id: string; name: string }[]>([]);
  const [createGenreModalOpen, setCreateGenreModalOpen] = useState(false);
  const [activeGenreCreationCallback, setActiveGenreCreationCallback] = useState<
    ((genreId: string) => void) | null
  >(null);

  const handleRequestCreateGenre = useCallback((onCreated: (genreId: string) => void) => {
    setActiveGenreCreationCallback(() => onCreated);
    setCreateGenreModalOpen(true);
  }, []);

  const handleConfirmNewGenreName = useCallback(
    (name: string) => {
      const genreId = makeLocalPendingGenreId();
      setPendingGenres((prev) => [...prev, { id: genreId, name }]);
      if (activeGenreCreationCallback) {
        activeGenreCreationCallback(genreId);
        setActiveGenreCreationCallback(null);
      }
    },
    [activeGenreCreationCallback],
  );

  const submitImport = async (request: AlbumImportRequest) => {
    setSubmitError(null);
    const failed = await runImport(request);
    if (failed) {
      const message = getAlbumImportMessage(failed);
      setSubmitError(message);
      toast.error(message);
      return;
    }
    const count = request.tracks.length;
    toast.success(
      request.cover
        ? `Uploaded ${count} track${count !== 1 ? 's' : ''} and updated album cover`
        : `Successfully uploaded ${count} track${count !== 1 ? 's' : ''}`,
    );
    redirectIfStillHere(() =>
      navigate({ to: '/app/library/albums/$id', params: { id: album.id } }),
    );
  };

  const {
    tracks,
    isScanningCovers,
    tracksWithCovers,
    selectedCoverTrackId,
    setSelectedCoverTrackId,
    fileInputRef,
    addFiles,
    updateTrack,
    removeTrack,
    clearAll,
    handleSubmit,
  } = useBulkTrackUpload({
    album,
    onSubmit: (selected, cover) => submitImport({ album, tracks: selected, cover, pendingGenres }),
  });

  const usedGenreIdsFromTracks = useMemo(() => {
    const used = new Set<string>();
    for (const t of tracks) {
      for (const gid of t.genreIds ?? []) {
        used.add(gid);
      }
    }
    return used;
  }, [tracks]);

  const activePendingGenres = useMemo(
    () => pendingGenres.filter((p) => usedGenreIdsFromTracks.has(p.id)),
    [pendingGenres, usedGenreIdsFromTracks],
  );

  const hasInvalidTracks = tracks.some(
    (t) => !t.title.trim() || t.trackNumber < 1 || t.diskNumber < 1,
  );
  const isFormValid = tracks.length > 0 && !hasInvalidTracks && !isLoadingGenres;
  const isSubmitting = isImporting;

  // Once a track exists the form no longer matches the server; show what is saved instead.
  if (report && Object.keys(report.progress.trackIds).length > 0) {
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
    <div className="-mx-4 flex max-lg:h-full min-h-0 w-[calc(100%+2rem)] min-w-0 flex-col gap-6 overflow-y-auto px-4 pb-6 md:pb-8 lg:h-[calc(100dvh-15rem)] lg:max-h-[calc(100dvh-15rem)] lg:min-h-[calc(100dvh-15rem)] lg:px-6 xl:px-8">
      <div className="mx-auto flex min-h-0 w-full min-w-0 max-w-[1920px] flex-col gap-6 overflow-visible lg:flex-1 lg:min-h-0">
        <div className="flex shrink-0 flex-col gap-2">
          <Alert className="border-primary/20 bg-primary/5">
            <InfoIcon size={20} className="text-primary" />
            <AlertTitle className="text-primary">Add songs</AlertTitle>
            <AlertDescription className="text-muted-foreground">
              Add one or more audio files to{' '}
              <span className="font-medium text-foreground">{album.name}</span>. Metadata is read
              from files; edit titles, disc/track numbers, explicit flag, and genres before
              uploading — same flow as when creating an album from files.
            </AlertDescription>
          </Alert>
        </div>

        <CreateLibraryGenreNameModal
          open={createGenreModalOpen}
          onOpenChange={(open) => {
            setCreateGenreModalOpen(open);
            if (!open) setActiveGenreCreationCallback(null);
          }}
          pendingGenreNames={activePendingGenres.map((p) => p.name)}
          existingGenres={genres.map((g) => ({ id: g.id, name: g.name, slug: g.slug }))}
          onConfirm={handleConfirmNewGenreName}
        />

        <GlobalDropzone
          onDrop={addFiles}
          overlayTitle="Drop audio files to upload"
          overlayDescription="Your tracks will be processed automatically"
        >
          <form
            onSubmit={(e) => {
              if (isFormValid) {
                handleSubmit(e);
                return;
              }
              e.preventDefault();
              setShowErrors(true);
              if (tracks.length === 0) {
                e.currentTarget.querySelector<HTMLElement>('[data-audio-drop]')?.focus();
              } else {
                focusFirstInvalidField(e.currentTarget);
              }
            }}
            className="relative flex w-full min-w-0 flex-col gap-6 lg:min-h-0 lg:flex-1 lg:flex-col overflow-visible"
          >
            {/* Row 1: short album glance */}
            <div className="flex w-full min-w-0 flex-row items-center gap-4 rounded-xl border border-border/60 bg-muted/10 px-4 py-3 sm:gap-5 sm:px-5">
              <div className="relative size-16 shrink-0 overflow-hidden rounded-lg border border-foreground/10 bg-surface shadow-sm sm:size-20">
                {album.cover?.url ? (
                  <img src={album.cover.url} alt={album.name} className="size-full object-cover" />
                ) : (
                  <div className="flex size-full items-center justify-center">
                    <DiscIcon
                      className="size-8 text-muted-foreground sm:size-10"
                      weight="duotone"
                    />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-muted-foreground">Album</p>
                <p className="truncate text-base font-semibold leading-tight sm:text-lg">
                  {album.name}
                </p>
                <p className="mt-0.5 truncate text-sm text-muted-foreground">
                  {album.artists?.length
                    ? album.artists.map((a) => a.name).join(', ')
                    : UNKNOWN_ARTIST_LABEL}
                </p>
              </div>
            </div>

            <Separator />

            {/* Row 2+: song upload (full width) */}
            <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col gap-6 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
              <div className="space-y-2">
                <h3 className="heading-group">Audio files</h3>
                <AlbumAudioDropCard
                  fileInputRef={fileInputRef}
                  onAddFiles={addFiles}
                  compact={tracks.length > 0}
                  error={
                    showErrors && tracks.length === 0 ? 'Choose at least one audio file' : undefined
                  }
                />
              </div>

              {tracks.length > 0 && (
                <>
                  {isScanningCovers && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <CircleNotchIcon className="h-4 w-4 animate-spin" />
                      Scanning tracks for cover art...
                    </div>
                  )}

                  {!isScanningCovers && tracksWithCovers.length > 0 && (
                    <CoverSelectionBanner
                      variant="prominent"
                      albumHasCover={!!album.cover?.url}
                      tracksWithCovers={tracksWithCovers}
                      selectedCoverTrackId={selectedCoverTrackId}
                      onSelectCover={setSelectedCoverTrackId}
                    />
                  )}

                  {tracksWithCovers.length > 0 && !isScanningCovers && <Separator />}

                  <LibraryAlbumFromFilesTracksSection
                    tracks={tracks}
                    genres={genres}
                    pendingGenres={activePendingGenres}
                    isLoadingGenres={isLoadingGenres}
                    submitError={submitError}
                    isFormValid={isFormValid}
                    isSubmitting={isSubmitting}
                    isLoadingArtists={false}
                    progressStep={isSubmitting ? 'Uploading…' : null}
                    cancelTo="/app/library/albums"
                    showActions={false}
                    onUpdateTrack={updateTrack}
                    onRemoveTrack={removeTrack}
                    onClearTracks={clearAll}
                    onRequestCreateGenre={handleRequestCreateGenre}
                    showErrors={showErrors}
                  />
                </>
              )}
            </div>

            {importStatus ? <ImportStatusPanel status={importStatus} className="shrink-0" /> : null}

            <FormActions>
              <Button asChild variant="secondary" type="button">
                <Link to="/app/library/albums/$id" params={{ id: album.id }}>
                  Cancel
                </Link>
              </Button>
              <Button type="submit" disabled={isSubmitting || isLoadingGenres}>
                {isSubmitting ? (
                  <>
                    <CircleNotchIcon className="mr-2 h-4 w-4 animate-spin" />
                    Uploading…
                  </>
                ) : (
                  <>
                    <UploadSimpleIcon className="mr-2 h-4 w-4" />
                    {tracks.length === 0
                      ? 'Upload tracks'
                      : `Upload ${tracks.length} track${tracks.length !== 1 ? 's' : ''}`}
                  </>
                )}
              </Button>
            </FormActions>
          </form>
        </GlobalDropzone>
      </div>
    </div>
  );
}
