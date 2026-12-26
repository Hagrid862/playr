import { EmptyState } from '@/components/app/EmptyState';
import { SortControl } from '@/components/search/SortControl';
import { PlayingIndicator } from '@/components/library/PlayingIndicator';
import { AddToPlaylistSubmenu } from '@/components/playlists/AddToPlaylistSubmenu';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { Spinner } from '@/components/ui/spinner';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useDeleteLibraryTrack } from '@/hooks/api/library-tracks/useDeleteLibraryTrack';
import { useLibraryTracksInfinite } from '@/hooks/api/library-tracks/useLibraryTracksInfinite';
import { useLibraryListSearch } from '@/hooks/useLibraryListSearch';
import { useIsMobile } from '@/hooks/use-mobile';
import { UNKNOWN_ARTIST_LABEL } from '@/lib/display-constants';
import { ENTITY_ICONS } from '@/lib/entity-icons';
import { findPageScroller } from '@/lib/page-scroller';
import { TOUCH_MENU_CLASS } from '@/lib/touch-menu';
import { TrackActionsButton } from '@/components/library/TrackActionsButton';
import { defaultSortOrder, validateSongsSearch } from '@/lib/library/listSearch';
import { ArtistFilter, GenreFilter } from '@/components/library/LibraryFilters';
import { LibraryToolbar } from '@/components/library/LibraryToolbar';
import { Button } from '@/components/ui/button';
import { getTrackAudioState } from '@/lib/library/trackAudioState';
import { zodTrackToPlaybackTrack } from '@/lib/playback/playback-mappers';
import { cn } from '@/lib/utils';
import { usePlayerStore } from '@/stores/player-store/player.store';
import type {
  LibraryTrackListSortBy,
  LibraryTrackListSortOrder,
  PlaybackTrack,
  ZodTrackListItem,
} from '@repo/contracts';
import {
  CaretDownIcon,
  CaretUpIcon,
  DiscIcon,
  PencilIcon,
  PlayIcon,
  QueueIcon,
  TrashIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { type VirtualItem, useVirtualizer } from '@tanstack/react-virtual';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { formatDuration } from '@/lib/format-time';
import { ConfirmDialog } from '@/components/app/ConfirmDialog';

export const Route = createFileRoute('/app/library/songs/')({
  component: LibrarySongsPage,
  validateSearch: validateSongsSearch,
  staticData: {
    title: 'Songs',
    description: 'Library',
  },
});

const PAGE_SIZE = 100;
const FETCH_THRESHOLD = 20;
const MOBILE_ROW_ESTIMATE = 84;
const DESKTOP_ROW_ESTIMATE = 72;
const COL_COUNT = 6;
/** Space between the rounded header card and the first track row (desktop table). */
const DESKTOP_HEADER_BODY_GAP_CLASS = 'h-4 min-h-4';

/** Sticky thead only; rounding and surface live on header cells (see row class). */
const songsTableHeaderStickyClass =
  'sticky top-0 z-20 border-0 bg-background p-0 shadow-none [&_tr]:border-0';

/**
 * Header row chrome: with `border-separate`, rounding and border on the end cells
 * (`border-collapse: collapse` ignores radius on thead/tr in browsers).
 */
const songsTableHeaderRowClass =
  'shadow-md hover:bg-transparent [&>th]:border-b [&>th]:border-t [&>th]:border-border/60 [&>th]:bg-card [&>th]:dark:bg-muted [&>th:first-child]:rounded-bl-xl [&>th:first-child]:rounded-tl-xl [&>th:first-child]:border-l [&>th:last-child]:rounded-br-xl [&>th:last-child]:rounded-tr-xl [&>th:last-child]:border-r';

/** Inset wash for the playing row; hover/active repeat the same shadow so hover does not apply the default row hover wash. */
const songsTablePlaybackRowShadowClass =
  'shadow-[inset_0_0_0_100vmax_color-mix(in_oklab,var(--foreground)_6%,transparent)] hover:shadow-[inset_0_0_0_100vmax_color-mix(in_oklab,var(--foreground)_6%,transparent)] active:shadow-[inset_0_0_0_100vmax_color-mix(in_oklab,var(--foreground)_6%,transparent)]';

/** The same inset geometry at rest (alpha 0) so hover/active can interpolate; `shadow-none`→inset does not animate. */
const songsTableDataRowClass =
  'relative z-0 overflow-hidden rounded-xl border-b-0 bg-transparent shadow-[inset_0_0_0_100vmax_color-mix(in_oklab,var(--foreground)_0%,transparent)] transition-shadow duration-300 ease-out hover:z-10 [&>td]:border-0 [&>td]:bg-transparent';

const MOBILE_SORT_OPTIONS: readonly { value: LibraryTrackListSortBy | 'default'; label: string }[] =
  [
    { value: 'default', label: 'Album order' },
    { value: 'title', label: 'Title' },
    { value: 'artist', label: 'Artist' },
    { value: 'album', label: 'Album' },
    { value: 'year', label: 'Year' },
    { value: 'addedAt', label: 'Date added' },
    { value: 'trackNumber', label: 'Track number' },
    { value: 'duration', label: 'Time' },
  ];

function getTrackPlayability(track: ZodTrackListItem) {
  const { isProcessing, isFailed } = getTrackAudioState(track);
  return { isProcessing, isFailed, isDisabled: isProcessing || isFailed };
}

function LibrarySongContextMenuContent({
  track,
  isDisabled,
  onEdit,
  onPlayNext,
  onAddToQueue,
  onDelete,
}: {
  track: ZodTrackListItem;
  isDisabled: boolean;
  onEdit: (track: ZodTrackListItem) => void;
  onPlayNext: () => void;
  onAddToQueue: () => void;
  onDelete: (t: { id: string; title: string }) => void;
}) {
  return (
    <ContextMenuContent className={TOUCH_MENU_CLASS}>
      <ContextMenuItem onClick={() => onEdit(track)} className="gap-2">
        <PencilIcon size={16} />
        Edit
      </ContextMenuItem>
      <ContextMenuItem onClick={onPlayNext} className="gap-2" disabled={isDisabled}>
        <PlayIcon size={16} />
        Play Next
      </ContextMenuItem>
      <ContextMenuItem onClick={onAddToQueue} className="gap-2" disabled={isDisabled}>
        <QueueIcon size={16} />
        Add to Queue
      </ContextMenuItem>
      <AddToPlaylistSubmenu trackId={track.id} />
      <ContextMenuSeparator />
      <ContextMenuItem
        onClick={() => onDelete({ id: track.id, title: track.title })}
        variant="destructive"
        className="gap-2"
      >
        <TrashIcon size={16} />
        Delete
      </ContextMenuItem>
    </ContextMenuContent>
  );
}

function artistLine(track: ZodTrackListItem) {
  const names = track.artists?.map((a) => a.name).filter(Boolean);
  if (names?.length) return names.join(', ');
  return UNKNOWN_ARTIST_LABEL;
}

type LibrarySongsSortState = {
  sortBy: LibraryTrackListSortBy;
  sortOrder: LibraryTrackListSortOrder;
} | null;

function SortableColumnHead({
  label,
  column,
  sortState,
  onSortColumn,
  className,
  headClassName,
  align = 'start',
}: {
  label: string;
  column: LibraryTrackListSortBy;
  sortState: LibrarySongsSortState;
  onSortColumn: (column: LibraryTrackListSortBy) => void;
  className?: string;
  /** Classes for the cell only, not for the button in it. */
  headClassName?: string;
  align?: 'start' | 'end';
}) {
  const active = sortState?.sortBy === column;
  const order = active ? sortState.sortOrder : null;

  return (
    <TableHead
      className={cn(
        'px-3 text-muted-foreground',
        align === 'end' && 'text-right',
        className,
        headClassName,
      )}
    >
      <button
        type="button"
        className={cn(
          '-mx-1 inline-flex max-w-full items-center gap-1 rounded-md px-1 py-0.5 text-left font-medium text-foreground/90 pointer-coarse:min-h-11 pointer-coarse:min-w-11 hover:bg-muted/60 hover:text-foreground',
          align === 'end' && 'w-full justify-end',
          active && 'text-foreground',
          className,
        )}
        aria-sort={order === 'asc' ? 'ascending' : order === 'desc' ? 'descending' : 'none'}
        onClick={() => onSortColumn(column)}
      >
        <span className="truncate">{label}</span>
        {order === 'asc' ? (
          <CaretUpIcon className="size-3.5 shrink-0 opacity-70" weight="bold" aria-hidden />
        ) : order === 'desc' ? (
          <CaretDownIcon className="size-3.5 shrink-0 opacity-70" weight="bold" aria-hidden />
        ) : null}
      </button>
    </TableHead>
  );
}

function LibrarySongsDesktopTableChrome({
  sortState,
  onSortColumn,
}: {
  sortState: LibrarySongsSortState;
  onSortColumn: (column: LibraryTrackListSortBy) => void;
}) {
  return (
    <>
      <colgroup>
        <col style={{ width: 56 }} />
        <col style={{ width: '38%' }} />
        <col style={{ width: '21%' }} />
        <col style={{ width: '21%' }} />
        <col style={{ width: 52 }} />
        {/* Wider on touch screens, for the actions button beside the time. */}
        <col className="w-18 pointer-coarse:w-30" />
      </colgroup>
      <TableHeader className={songsTableHeaderStickyClass}>
        <TableRow className={songsTableHeaderRowClass}>
          <TableHead className="px-3 text-muted-foreground" />
          <SortableColumnHead
            label="Title"
            column="title"
            sortState={sortState}
            onSortColumn={onSortColumn}
          />
          <SortableColumnHead
            label="Artist"
            column="artist"
            sortState={sortState}
            onSortColumn={onSortColumn}
          />
          <SortableColumnHead
            label="Album"
            column="album"
            sortState={sortState}
            onSortColumn={onSortColumn}
          />
          <SortableColumnHead
            label="#"
            column="trackNumber"
            sortState={sortState}
            onSortColumn={onSortColumn}
            align="end"
            className="tabular-nums"
          />
          <SortableColumnHead
            label="Time"
            column="duration"
            sortState={sortState}
            onSortColumn={onSortColumn}
            align="end"
            className="tabular-nums"
            headClassName="pointer-coarse:pr-11"
          />
        </TableRow>
      </TableHeader>
    </>
  );
}

function LibrarySongsDesktopInitialLoadShell({
  sortState,
  onSortColumn,
}: {
  sortState: LibrarySongsSortState;
  onSortColumn: (column: LibraryTrackListSortBy) => void;
}) {
  const scrollBottomPadClass = 'pb-0 max-md:pb-[env(safe-area-inset-bottom,0px)]';
  const desktopScrollClass = cn(
    'min-h-0 flex-1 overflow-y-auto overflow-x-auto custom-scrollbar',
    scrollBottomPadClass,
  );

  return (
    <div className={desktopScrollClass}>
      <div className="relative min-w-0">
        <table className="w-full min-w-176 pointer-coarse:min-w-168 table-fixed border-separate border-spacing-0 caption-bottom text-sm">
          <LibrarySongsDesktopTableChrome sortState={sortState} onSortColumn={onSortColumn} />
          <TableBody>
            <TableRow
              aria-hidden
              className="pointer-events-none border-0 hover:bg-transparent [&>td]:border-0"
            >
              <TableCell
                colSpan={COL_COUNT}
                className={cn('border-0 p-0', DESKTOP_HEADER_BODY_GAP_CLASS)}
              />
            </TableRow>
            <TableRow className="border-0 hover:bg-transparent [&>td]:border-0">
              <TableCell colSpan={COL_COUNT} className="border-0 p-0 py-14 md:py-20">
                <div className="flex flex-col items-center justify-center gap-5 px-4">
                  <div className="relative">
                    <div
                      className="absolute inset-0 scale-150 rounded-full bg-primary/10 blur-2xl motion-safe:animate-pulse"
                      aria-hidden
                    />
                    <div className="relative flex size-16 items-center justify-center rounded-xl border border-primary/25 bg-linear-to-b from-card to-muted/40 shadow-md ring-1 ring-foreground/5">
                      <DiscIcon className="size-9 text-primary/75" weight="duotone" />
                    </div>
                  </div>
                  <Spinner className="size-7 text-primary" aria-label="Loading songs" />
                  <p className="max-w-xs text-center text-sm font-medium leading-relaxed text-muted-foreground">
                    Loading your library…
                  </p>
                </div>
              </TableCell>
            </TableRow>
          </TableBody>
        </table>
      </div>
    </div>
  );
}

type LibrarySongsVirtualListProps = {
  variant: 'mobile' | 'desktop';
  tracks: ZodTrackListItem[];
  playbackTracks: PlaybackTrack[];
  playTrack: (track: PlaybackTrack, remainder?: PlaybackTrack[]) => void;
  addToQueue: (track: PlaybackTrack) => void;
  playNext: (track: PlaybackTrack) => void;
  onEditTrack: (track: ZodTrackListItem) => void;
  onRequestDeleteTrack: (track: { id: string; title: string }) => void;
  currentTrack: PlaybackTrack | null;
  isPlaying: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => Promise<unknown>;
  sortState: LibrarySongsSortState;
  onSortColumn: (column: LibraryTrackListSortBy) => void;
};

function LibrarySongsVirtualList({
  variant,
  tracks,
  playbackTracks,
  playTrack,
  addToQueue,
  playNext,
  onEditTrack,
  onRequestDeleteTrack,
  currentTrack,
  isPlaying,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  sortState,
  onSortColumn,
}: LibrarySongsVirtualListProps) {
  'use no memo';

  const scrollRef = useRef<HTMLDivElement>(null);
  /** Phones scroll the whole page; the table keeps its own element. */
  const isPageScroll = variant === 'mobile';
  const [page, setPage] = useState<{ element: HTMLElement; offset: number } | null>(null);

  useLayoutEffect(() => {
    const list = scrollRef.current;
    if (!isPageScroll || !list) return;
    const measure = () => {
      const element = findPageScroller(list);
      const offset = Math.round(
        list.getBoundingClientRect().top - element.getBoundingClientRect().top + element.scrollTop,
      );
      setPage((previous) =>
        previous?.element === element && previous.offset === offset
          ? previous
          : { element, offset },
      );
    };
    measure();
    // The toolbar above can rewrap, which moves the list.
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
    // Which box scrolls is only clear once the rows give the list its height.
  }, [isPageScroll, tracks.length]);

  const estimateSize = variant === 'mobile' ? MOBILE_ROW_ESTIMATE : DESKTOP_ROW_ESTIMATE;

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual; see TanStack/virtual#1119
  const virtualizer = useVirtualizer({
    count: tracks.length,
    getScrollElement: () => (isPageScroll ? (page?.element ?? null) : scrollRef.current),
    estimateSize: () => estimateSize,
    overscan: 12,
    scrollMargin: isPageScroll ? (page?.offset ?? 0) : 0,
    // Otherwise attaching to the page would scroll it back to the top.
    initialOffset: () => page?.element.scrollTop ?? 0,
    /** ~1¼ row of space after the last song when scrolled to the end; the page has its own. */
    paddingEnd: isPageScroll ? 0 : Math.round(estimateSize * 1.25),
  });

  const lastVisibleIndex = virtualizer.getVirtualItems().at(-1)?.index ?? 0;

  useEffect(() => {
    if (
      tracks.length > 0 &&
      lastVisibleIndex >= tracks.length - FETCH_THRESHOLD &&
      hasNextPage &&
      !isFetchingNextPage
    ) {
      void fetchNextPage();
    }
  }, [tracks.length, lastVisibleIndex, hasNextPage, isFetchingNextPage, fetchNextPage]);

  /** Flush to layout bottom; player floats above. Safe area only on notched phones. */
  const scrollBottomPadClass = 'pb-0 max-md:pb-[env(safe-area-inset-bottom,0px)]';

  const desktopScrollClass = cn(
    'min-h-0 flex-1 overflow-y-auto overflow-x-auto custom-scrollbar',
    scrollBottomPadClass,
  );

  if (variant === 'mobile') {
    return (
      <div
        ref={scrollRef}
        className="relative w-full"
        style={{ height: `${virtualizer.getTotalSize()}px` }}
      >
        {virtualizer.getVirtualItems().map((virtualRow: VirtualItem) => {
          const track = tracks[virtualRow.index];
          if (!track) return null;
          const { isProcessing, isFailed, isDisabled } = getTrackPlayability(track);
          const coverUrl = track.album?.cover?.url;
          const active = currentTrack?.id === track.id;

          return (
            <div
              key={track.id}
              className="absolute left-0 top-0 w-full"
              style={{
                height: `${virtualRow.size}px`,
                transform: `translateY(${virtualRow.start - virtualizer.options.scrollMargin}px)`,
              }}
            >
              <ContextMenu>
                <ContextMenuTrigger asChild>
                  <div className="relative">
                    <button
                      type="button"
                      disabled={isDisabled}
                      aria-disabled={isDisabled}
                      aria-label={`Play ${track.title} by ${artistLine(track)}`}
                      aria-current={active ? 'true' : undefined}
                      onClick={() => playTrack(zodTrackToPlaybackTrack(track), playbackTracks)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors pointer-coarse:pr-12',
                        isDisabled
                          ? 'cursor-not-allowed opacity-60'
                          : 'cursor-pointer hover:bg-surface/40 active:scale-[0.99]',
                        active ? 'bg-foreground/10' : '',
                      )}
                    >
                      <div className="relative size-12 shrink-0 overflow-hidden rounded-md ring-1 ring-foreground/10">
                        {coverUrl ? (
                          <img src={coverUrl} alt="" className="size-full object-cover" />
                        ) : (
                          <div className="flex size-full items-center justify-center bg-muted">
                            <ENTITY_ICONS.track
                              className="size-6 text-muted-foreground"
                              weight="duotone"
                            />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {isProcessing ? (
                            <Spinner className="size-4 shrink-0" aria-label="Processing" />
                          ) : isFailed ? (
                            <WarningIcon
                              className="size-4 shrink-0 text-amber-500"
                              weight="fill"
                              aria-label="Processing failed"
                            />
                          ) : null}
                          {active ? <PlayingIndicator isPlaying={isPlaying} /> : null}
                          <span
                            className={cn(
                              'line-clamp-2 min-w-0 break-words font-semibold',
                              active ? 'text-primary' : 'text-foreground',
                            )}
                          >
                            {track.title}
                          </span>
                        </div>
                        <div className="truncate text-sm text-muted-foreground">
                          {artistLine(track)}
                        </div>
                      </div>
                      <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                        {formatDuration(track.duration)}
                      </span>
                    </button>
                    <TrackActionsButton
                      title={track.title}
                      className="absolute right-0 top-1/2 -translate-y-1/2"
                    />
                  </div>
                </ContextMenuTrigger>
                <LibrarySongContextMenuContent
                  track={track}
                  isDisabled={isDisabled}
                  onEdit={onEditTrack}
                  onPlayNext={() => playNext(zodTrackToPlaybackTrack(track))}
                  onAddToQueue={() => addToQueue(zodTrackToPlaybackTrack(track))}
                  onDelete={onRequestDeleteTrack}
                />
              </ContextMenu>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div ref={scrollRef} className={desktopScrollClass}>
      <div className="relative min-w-0">
        <table className="w-full min-w-176 pointer-coarse:min-w-168 table-fixed border-separate border-spacing-0 caption-bottom text-sm">
          <LibrarySongsDesktopTableChrome sortState={sortState} onSortColumn={onSortColumn} />
          <TableBody>
            <TableRow
              aria-hidden
              className="pointer-events-none border-0 hover:bg-transparent [&>td]:border-0"
            >
              <TableCell
                colSpan={COL_COUNT}
                className={cn('border-0 p-0', DESKTOP_HEADER_BODY_GAP_CLASS)}
              />
            </TableRow>
            {virtualizer.getVirtualItems().length > 0 &&
            virtualizer.getVirtualItems()[0]!.start > 0 ? (
              <TableRow className="border-b-0 hover:bg-transparent [&>td]:border-0">
                <TableCell
                  colSpan={COL_COUNT}
                  className="p-0"
                  style={{ height: `${virtualizer.getVirtualItems()[0]!.start}px` }}
                />
              </TableRow>
            ) : null}
            {virtualizer.getVirtualItems().map((virtualRow: VirtualItem) => {
              const track = tracks[virtualRow.index];
              if (!track) return null;
              const { isProcessing, isFailed, isDisabled } = getTrackPlayability(track);
              const coverUrl = track.album?.cover?.url;
              const active = currentTrack?.id === track.id;
              const albumName = track.album?.name?.trim() || '—';

              return (
                <ContextMenu key={track.id}>
                  <ContextMenuTrigger asChild>
                    <TableRow
                      className={cn(
                        songsTableDataRowClass,
                        'cursor-pointer',
                        active && songsTablePlaybackRowShadowClass,
                        !isDisabled &&
                          !active &&
                          'hover:shadow-[inset_0_0_0_100vmax_color-mix(in_oklab,var(--foreground)_4%,transparent)] active:shadow-[inset_0_0_0_100vmax_color-mix(in_oklab,var(--foreground)_7%,transparent)]',
                        isDisabled && 'cursor-not-allowed opacity-60',
                      )}
                      aria-disabled={isDisabled}
                      aria-current={active ? 'true' : undefined}
                      onClick={() => {
                        if (isDisabled) return;
                        playTrack(zodTrackToPlaybackTrack(track), playbackTracks);
                      }}
                    >
                      <TableCell className="px-3 py-2 align-middle">
                        <div className="relative mx-auto size-10 shrink-0 overflow-hidden rounded-md ring-1 ring-foreground/10">
                          {coverUrl ? (
                            <img src={coverUrl} alt="" className="size-full object-cover" />
                          ) : (
                            <div className="flex size-full items-center justify-center bg-muted">
                              <ENTITY_ICONS.track
                                className="size-5 text-muted-foreground"
                                weight="duotone"
                              />
                            </div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="overflow-hidden px-3 py-2 align-middle">
                        <div className="flex min-w-0 items-center gap-2">
                          {isProcessing ? (
                            <Spinner className="size-4 shrink-0" aria-label="Processing" />
                          ) : isFailed ? (
                            <WarningIcon
                              className="size-4 shrink-0 text-amber-500"
                              weight="fill"
                              aria-label="Processing failed"
                            />
                          ) : null}
                          {active ? <PlayingIndicator isPlaying={isPlaying} /> : null}
                          <span
                            className={cn('min-w-0 truncate font-medium', active && 'text-primary')}
                          >
                            {track.title}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="overflow-hidden px-3 py-2 align-middle whitespace-normal">
                        {/* One line on touch screens: the links' padded hit area needs the box to stay one tall. */}
                        <div className="line-clamp-2 text-muted-foreground pointer-coarse:block pointer-coarse:truncate pointer-coarse:py-3.5">
                          {track.artists && track.artists.length > 0 ? (
                            track.artists.map((artist, i) => (
                              <span key={artist.id} className="inline">
                                {i > 0 && <span className="text-muted-foreground/80"> · </span>}
                                <Link
                                  to="/app/library/artists/$id"
                                  params={{ id: artist.id }}
                                  // Touch: a box of its own, so that a short name ("AC/DC") is still 44px wide.
                                  className="text-primary underline-offset-4 pointer-coarse:-my-3.5 pointer-coarse:inline-block pointer-coarse:max-w-full pointer-coarse:min-w-11 pointer-coarse:truncate pointer-coarse:py-3.5 pointer-coarse:align-top pointer-coarse:text-muted-foreground hover:underline"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {artist.name}
                                </Link>
                              </span>
                            ))
                          ) : (
                            <span>{UNKNOWN_ARTIST_LABEL}</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="overflow-hidden px-3 py-2 align-middle">
                        <Link
                          to="/app/library/albums/$id"
                          params={{ id: track.albumId }}
                          className="block truncate text-primary underline-offset-4 pointer-coarse:py-3.5 pointer-coarse:text-muted-foreground hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {albumName}
                        </Link>
                      </TableCell>
                      <TableCell className="px-3 py-2 text-right text-muted-foreground tabular-nums">
                        {track.diskNumber && track.diskNumber > 1
                          ? `${track.diskNumber}-${track.trackNumber}`
                          : track.trackNumber}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-right text-muted-foreground tabular-nums">
                        <div className="flex items-center justify-end gap-1">
                          {formatDuration(track.duration)}
                          <TrackActionsButton title={track.title} className="-my-2 -mr-3" />
                        </div>
                      </TableCell>
                    </TableRow>
                  </ContextMenuTrigger>
                  <LibrarySongContextMenuContent
                    track={track}
                    isDisabled={isDisabled}
                    onEdit={onEditTrack}
                    onPlayNext={() => playNext(zodTrackToPlaybackTrack(track))}
                    onAddToQueue={() => addToQueue(zodTrackToPlaybackTrack(track))}
                    onDelete={onRequestDeleteTrack}
                  />
                </ContextMenu>
              );
            })}
            {(() => {
              const items = virtualizer.getVirtualItems();
              const last = items.at(-1);
              if (!last) return null;
              const pad = virtualizer.getTotalSize() - (last.start + last.size);
              if (pad <= 0) return null;
              return (
                <TableRow className="border-b-0 hover:bg-transparent [&>td]:border-0">
                  <TableCell colSpan={COL_COUNT} className="p-0" style={{ height: `${pad}px` }} />
                </TableRow>
              );
            })()}
          </TableBody>
        </table>
      </div>
    </div>
  );
}

function LibrarySongsPage() {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const [trackToDelete, setTrackToDelete] = useState<{ id: string; title: string } | null>(null);
  const search = Route.useSearch();
  const navigateList = Route.useNavigate();
  const [current, setSearch] = useLibraryListSearch({
    list: 'songs',
    search,
    validate: validateSongsSearch,
    onSearchChange: (next) => void navigateList({ search: next, replace: true }),
  });
  const sortState: LibrarySongsSortState = current.sort
    ? { sortBy: current.sort, sortOrder: current.order ?? defaultSortOrder(current.sort) }
    : null;

  const setSortState = (next: LibrarySongsSortState) =>
    setSearch({ ...current, sort: next?.sortBy, order: next?.sortOrder });

  const handleSortColumn = (column: LibraryTrackListSortBy) => {
    if (sortState?.sortBy !== column) setSortState({ sortBy: column, sortOrder: 'asc' });
    else if (sortState.sortOrder === 'asc') setSortState({ sortBy: column, sortOrder: 'desc' });
    else setSortState(null);
  };

  const tracksQuery = useLibraryTracksInfinite({
    limit: PAGE_SIZE,
    // Without a choice the songs are grouped by album, over the whole library.
    ...(sortState ?? { sortBy: 'album', sortOrder: 'asc' }),
    genreId: current.genre,
    artistId: current.artist,
  });
  const { playTrack, resume, addToQueue, playNext, currentTrack, isPlaying } = usePlayerStore();
  // Activating the paused current track continues it instead of starting from the beginning.
  const playOrResume = (track: PlaybackTrack, remainder?: PlaybackTrack[]) => {
    if (currentTrack?.id === track.id && !isPlaying) resume();
    else playTrack(track, remainder);
  };
  const { mutateAsync: deleteTrack, isPending: isDeletingTrack } = useDeleteLibraryTrack();

  const tracks = useMemo<ZodTrackListItem[]>(() => {
    const pages = tracksQuery.data?.pages;
    if (!pages?.length) return [];
    return pages.flatMap((page) => page.data?.items ?? []);
  }, [tracksQuery.data?.pages]);

  const playbackTracks = useMemo(() => tracks.map(zodTrackToPlaybackTrack), [tracks]);

  const totalFromFirstPage = tracksQuery.data?.pages[0]?.data?.total;
  const [lastKnownTotal, setLastKnownTotal] = useState<number | undefined>(undefined);
  if (typeof totalFromFirstPage === 'number' && totalFromFirstPage !== lastKnownTotal) {
    setLastKnownTotal(totalFromFirstPage);
  }

  // The previous sort's pages say nothing about what is left of the new one.
  const hasNextPage = tracksQuery.hasNextPage && !tracksQuery.isPlaceholderData;
  // An empty previous result says nothing about the list being fetched now.
  const isInitialLoad =
    (tracksQuery.isPending && tracksQuery.data === undefined) ||
    (tracksQuery.isPlaceholderData && (tracksQuery.data?.pages[0]?.data?.total ?? 0) === 0);
  const isError = tracksQuery.isError;

  const handleDeleteTrack = async () => {
    if (!trackToDelete) return;
    try {
      await deleteTrack(trackToDelete.id);
      setTrackToDelete(null);
      toast.success('Track deleted successfully');
    } catch (error) {
      console.error('Failed to delete track:', error);
      toast.error('Failed to delete track');
    }
  };

  const handleEditTrack = (track: ZodTrackListItem) => {
    navigate({
      to: '/app/library/albums/$id/songs/$songId/edit',
      params: { id: track.albumId, songId: track.id },
    });
  };

  const deleteTrackDialog = (
    <ConfirmDialog
      open={!!trackToDelete}
      onOpenChange={(open) => !open && setTrackToDelete(null)}
      title="Delete Track"
      description={
        <>
          Are you sure you want to delete{' '}
          <span className="font-semibold text-foreground">{trackToDelete?.title}</span>? This action
          cannot be undone.
        </>
      }
      confirmLabel="Delete Track"
      pendingLabel="Deleting..."
      isPending={isDeletingTrack}
      onConfirm={handleDeleteTrack}
    />
  );

  const paddedShellClass =
    'flex min-h-0 flex-1 flex-col gap-4 px-4 pt-4 pb-0 max-md:pb-[env(safe-area-inset-bottom,0px)]';

  /** Loaded list: no bottom shell padding, so the list meets the viewport edge (player overlays). */
  const songsLoadedShellClass =
    'flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-hidden px-4 pt-4 pb-0 max-md:pb-[env(safe-area-inset-bottom,0px)]';

  const isFiltered = Boolean(current.genre || current.artist);
  /** A new list starts at its top. */
  const listKey = [sortState?.sortBy, sortState?.sortOrder, current.genre, current.artist].join(
    ':',
  );

  const toolbar = (
    <LibraryToolbar
      className="px-0"
      filters={
        <>
          <GenreFilter
            value={current.genre}
            onChange={(genre) => setSearch({ ...current, genre })}
          />
          <ArtistFilter
            value={current.artist}
            onChange={(artist) => setSearch({ ...current, artist })}
          />
        </>
      }
    >
      <SortControl
        options={MOBILE_SORT_OPTIONS}
        value={sortState?.sortBy ?? 'default'}
        direction={sortState?.sortOrder ?? 'asc'}
        directionDisabled={!sortState}
        onValueChange={(value) =>
          setSortState(
            value === 'default' ? null : { sortBy: value, sortOrder: defaultSortOrder(value) },
          )
        }
        onDirectionChange={(sortOrder) => sortState && setSortState({ ...sortState, sortOrder })}
      />
    </LibraryToolbar>
  );

  if (isError) {
    return (
      <div className={paddedShellClass}>
        {toolbar}
        <p className="text-sm text-destructive">Could not load songs. Try again later.</p>
      </div>
    );
  }

  if (isInitialLoad) {
    if (isMobile) {
      return (
        <>
          <div className={paddedShellClass}>
            {toolbar}
            <div className="flex min-h-[min(360px,52dvh)] flex-1 flex-col items-center justify-center gap-5 rounded-xl border border-border/30 bg-linear-to-b from-card/90 via-card/50 to-muted/15 px-6 py-16 shadow-sm ring-1 ring-foreground/4 dark:ring-foreground/6">
              <div className="flex size-18 items-center justify-center rounded-xl border border-border/35 bg-background/70 shadow-inner">
                <DiscIcon className="size-10 text-muted-foreground/85" weight="duotone" />
              </div>
              <Spinner className="size-8 text-primary" aria-label="Loading songs" />
              <p className="max-w-[16rem] text-center text-sm font-medium leading-relaxed text-muted-foreground">
                Gathering your tracks…
              </p>
            </div>
          </div>
          {deleteTrackDialog}
        </>
      );
    }

    return (
      <>
        <div className={songsLoadedShellClass}>
          {toolbar}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <LibrarySongsDesktopInitialLoadShell
              sortState={sortState}
              onSortColumn={handleSortColumn}
            />
          </div>
        </div>
        {deleteTrackDialog}
      </>
    );
  }

  if (tracks.length === 0 && isFiltered) {
    return (
      <div className={paddedShellClass}>
        {toolbar}
        <EmptyState icon={ENTITY_ICONS.track} title="No songs match these filters">
          <Button
            type="button"
            variant="outline"
            onClick={() => setSearch({ ...current, genre: undefined, artist: undefined })}
          >
            Clear filters
          </Button>
        </EmptyState>
      </div>
    );
  }

  if (tracks.length === 0) {
    return (
      <div className={paddedShellClass}>
        <EmptyState
          icon={ENTITY_ICONS.track}
          title="No songs in your library."
          description="Create an album with audio files to see its songs here."
        >
          <Button asChild>
            <Link to="/app/library/albums/create">New album</Link>
          </Button>
        </EmptyState>
      </div>
    );
  }

  const variant = isMobile ? 'mobile' : 'desktop';

  return (
    // A clipping, height-bound shell would stop phones from scrolling the page.
    <div className={isMobile ? 'flex min-w-0 flex-col gap-4 px-4 pt-4' : songsLoadedShellClass}>
      {toolbar}
      <div
        className={isMobile ? 'min-w-0' : 'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'}
      >
        <LibrarySongsVirtualList
          key={`${variant}:${listKey}`}
          variant={variant}
          tracks={tracks}
          playbackTracks={playbackTracks}
          playTrack={playOrResume}
          addToQueue={addToQueue}
          playNext={playNext}
          onEditTrack={handleEditTrack}
          onRequestDeleteTrack={setTrackToDelete}
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          hasNextPage={hasNextPage}
          isFetchingNextPage={tracksQuery.isFetchingNextPage}
          fetchNextPage={tracksQuery.fetchNextPage}
          sortState={sortState}
          onSortColumn={handleSortColumn}
        />
      </div>
      {deleteTrackDialog}
    </div>
  );
}
