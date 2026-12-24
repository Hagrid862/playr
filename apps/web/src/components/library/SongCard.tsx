import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { PlayingIndicator } from '@/components/library/PlayingIndicator';
import { TrackActionsButton } from '@/components/library/TrackActionsButton';
import { TrackAudioStatusIcon } from '@/components/library/TrackAudioStatusIcon';
import { useCurrentTrack } from '@/hooks/useCurrentTrack';
import { UNKNOWN_ARTIST_LABEL } from '@/lib/display-constants';
import { ENTITY_ICONS } from '@/lib/entity-icons';
import { SONG_ROW_ACTIONS_SPACE_CLASS, SONG_ROW_COLUMNS_CLASS } from '@/lib/song-row-layout';
import { TOUCH_MENU_CLASS } from '@/lib/touch-menu';
import { cn } from '@/lib/utils';
import { PencilIcon, PlayIcon, QueueIcon, TrashIcon } from '@phosphor-icons/react';
import type { ZodArtist } from '@repo/contracts';
import { formatDuration } from '@/lib/format-time';
import { clickableFocusClass, clickableProps } from '@/lib/clickable-props';

interface SongCardProps {
  id: string;
  trackNumber: number;
  title: string;
  artists?: Pick<ZodArtist, 'id' | 'name'>[];
  duration: number;
  explicit?: boolean;
  /** Overrides the player state; by default the row marks itself when its track is loaded. */
  isActive?: boolean;
  isPlaying?: boolean;
  isProcessing?: boolean;
  isFailed?: boolean;
  onClick?: () => void;
  onEdit?: (id: string) => void;
  onDelete?: (track: { id: string; title: string }) => void;
  onAddToQueue?: () => void;
  onPlayNext?: () => void;
  /** Extra items (e.g. “Add to playlist”) rendered after queue actions. */
  extraMenu?: React.ReactNode;
  /** Album / track artwork thumbnail (e.g. playlist rows). Omit on album pages. */
  artworkUrl?: string | null;
  /** Keeps the thumbnail's place when there is no artwork, so titles stay aligned. */
  artworkPlaceholder?: boolean;
  /** Leaves out the number and time on phones, for rows that share the width with other controls. */
  compact?: boolean;
}

export function SongCard({
  id,
  trackNumber,
  title,
  artists,
  duration,
  explicit,
  isActive: isActiveProp,
  isPlaying: isPlayingProp,
  isProcessing,
  isFailed,
  onClick,
  onEdit,
  onDelete,
  onAddToQueue,
  onPlayNext,
  extraMenu,
  artworkUrl,
  artworkPlaceholder,
  compact,
}: SongCardProps) {
  const player = useCurrentTrack();
  const isActive = isActiveProp ?? player.currentTrackId === id;
  const isPlaying = isPlayingProp ?? (isActive && player.isPlaying);
  const isDisabled = isProcessing || isFailed;
  /** Rows without a click handler (e.g. while editing a playlist) do not look clickable. */
  const isPlayable = !isDisabled && Boolean(onClick);
  // Activating the paused current track continues it instead of starting from the beginning.
  const activate = player.currentTrackId === id && !player.isPlaying ? player.resume : onClick;
  const hasMenu = Boolean(onEdit || onDelete || onAddToQueue || onPlayNext || extraMenu);
  const resolvedArtworkUrl = artworkUrl != null && artworkUrl !== '' ? artworkUrl : undefined;

  const row = (
    <div
      className={cn(
        'group grid items-center py-3 rounded-xl transition-all active:scale-[1]',
        compact
          ? 'grid-cols-[minmax(0,1fr)] gap-4 px-2 sm:grid-cols-[3rem_minmax(0,1fr)_auto] sm:px-4'
          : SONG_ROW_COLUMNS_CLASS,
        hasMenu && SONG_ROW_ACTIONS_SPACE_CLASS,
        isDisabled && 'opacity-60 cursor-not-allowed',
        isPlayable && 'hover:bg-surface/40 cursor-pointer hover:scale-101',
        isActive ? 'bg-foreground/10' : '',
        clickableFocusClass,
      )}
      aria-current={isActive ? 'true' : undefined}
      {...(isPlayable && activate ? clickableProps(activate) : {})}
    >
      <div
        className={cn(
          'text-center text-sm font-bold text-muted-foreground/85 group-hover:text-primary transition-colors flex justify-center items-center',
          compact && 'max-sm:hidden',
        )}
      >
        {isProcessing || isFailed ? (
          <TrackAudioStatusIcon
            isProcessing={isProcessing}
            isFailed={isFailed}
            iconClassName="mx-auto"
          />
        ) : isActive && isPlaying ? (
          <PlayingIndicator isPlaying />
        ) : isActive ? (
          <>
            <span className={cn(isPlayable && 'group-hover:hidden')}>
              <PlayingIndicator isPlaying={false} />
            </span>
            {isPlayable ? (
              <PlayIcon className="hidden group-hover:block mx-auto" weight="fill" size={16} />
            ) : null}
          </>
        ) : isPlayable ? (
          <>
            <span className="group-hover:hidden">{trackNumber}</span>
            <PlayIcon className="hidden group-hover:block mx-auto" weight="fill" size={16} />
          </>
        ) : (
          <span>{trackNumber}</span>
        )}
      </div>

      <div className="min-w-0 flex items-center gap-2 sm:gap-3">
        {resolvedArtworkUrl ? (
          <img
            src={resolvedArtworkUrl}
            alt=""
            aria-hidden
            className="size-10 shrink-0 rounded-md object-cover bg-muted ring-1 ring-foreground/10"
          />
        ) : artworkPlaceholder ? (
          <div
            aria-hidden
            className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted ring-1 ring-foreground/10"
          >
            <ENTITY_ICONS.track className="size-5 text-muted-foreground" weight="duotone" />
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <div
              className={cn(
                // Two lines on phones, where one line would leave only the first word.
                'min-w-0 text-base font-bold line-clamp-2 break-words sm:block sm:truncate',
                isActive ? 'text-primary' : 'text-foreground/90 group-hover:text-foreground',
              )}
            >
              {title}
            </div>
            {explicit && (
              <span className="flex items-center justify-center size-3.5 bg-muted-foreground text-[10px] font-bold text-background rounded-[2px] shrink-0 translate-y-px">
                E
              </span>
            )}
          </div>
          <div className="truncate text-xs font-medium text-muted-foreground/85 group-hover:text-muted-foreground">
            {artists?.length ? artists.map((a) => a.name).join(', ') : UNKNOWN_ARTIST_LABEL}
          </div>
        </div>
      </div>

      <div
        className={cn(
          'text-sm font-bold text-muted-foreground/85 tabular-nums group-hover:text-foreground/80',
          compact && 'max-sm:hidden',
        )}
      >
        {formatDuration(duration)}
      </div>
    </div>
  );

  if (!hasMenu) return row;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className="relative">
          {row}
          <TrackActionsButton
            title={title}
            className="absolute right-0 top-1/2 -translate-y-1/2 sm:right-1"
          />
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className={TOUCH_MENU_CLASS}>
        {onEdit ? (
          <ContextMenuItem onClick={() => onEdit(id)} className="gap-2">
            <PencilIcon size={16} />
            Edit
          </ContextMenuItem>
        ) : null}
        {onPlayNext && (
          <ContextMenuItem onClick={onPlayNext} className="gap-2" disabled={isDisabled}>
            <PlayIcon size={16} />
            Play Next
          </ContextMenuItem>
        )}
        {onAddToQueue && (
          <ContextMenuItem onClick={onAddToQueue} className="gap-2" disabled={isDisabled}>
            <QueueIcon size={16} />
            Add to Queue
          </ContextMenuItem>
        )}
        {extraMenu}
        {onDelete ? (
          <ContextMenuItem
            onClick={() => onDelete({ id, title })}
            variant="destructive"
            className="gap-2"
          >
            <TrashIcon size={16} />
            Delete
          </ContextMenuItem>
        ) : null}
      </ContextMenuContent>
    </ContextMenu>
  );
}
