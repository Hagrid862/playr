import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { TrackAudioStatusIcon } from '@/components/library/TrackAudioStatusIcon';
import { UNKNOWN_ARTIST_LABEL } from '@/lib/display-constants';
import { cn } from '@/lib/utils';
import { PencilIcon, PlayIcon, QueueIcon, TrashIcon } from '@phosphor-icons/react';
import type { ZodArtist } from '@repo/contracts';

interface SongCardProps {
  id: string;
  trackNumber: number;
  title: string;
  artists?: Pick<ZodArtist, 'id' | 'name'>[];
  duration: number;
  explicit?: boolean;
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
}

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
}

export function SongCard({
  id,
  trackNumber,
  title,
  artists,
  duration,
  explicit,
  isActive,
  isPlaying,
  isProcessing,
  isFailed,
  onClick,
  onEdit,
  onDelete,
  onAddToQueue,
  onPlayNext,
  extraMenu,
  artworkUrl,
}: SongCardProps) {
  const isDisabled = isProcessing || isFailed;
  const resolvedArtworkUrl = artworkUrl != null && artworkUrl !== '' ? artworkUrl : undefined;

  return (
    <ContextMenu>
      <ContextMenuTrigger>
        <div
          className={cn(
            'group grid grid-cols-[3rem_1fr_auto] gap-4 items-center px-4 py-3 rounded-xl transition-all active:scale-[1]',
            isDisabled
              ? 'opacity-60 cursor-not-allowed'
              : 'hover:bg-surface/40 cursor-pointer hover:scale-101',
            isActive ? 'bg-foreground/10' : '',
          )}
          onClick={isDisabled ? undefined : onClick}
        >
          <div className="text-center text-sm font-bold text-muted-foreground/85 group-hover:text-primary transition-colors flex justify-center items-center">
            {isProcessing || isFailed ? (
              <TrackAudioStatusIcon
                isProcessing={isProcessing}
                isFailed={isFailed}
                iconClassName="mx-auto"
              />
            ) : isActive && isPlaying ? (
              <div className="flex items-end gap-0.5 h-3">
                <div className="w-1 h-3 bg-green-500 animate-music-bar-1" />
                <div className="w-1 h-2 bg-green-500 animate-music-bar-2" />
                <div className="w-1 h-3 bg-green-500 animate-music-bar-3" />
              </div>
            ) : (
              <>
                <span className={cn('group-hover:hidden', isActive && !isPlaying ? 'hidden' : '')}>
                  {trackNumber}
                </span>
                <PlayIcon
                  className={cn(
                    'hidden group-hover:block mx-auto',
                    isActive && !isPlaying ? 'block' : '',
                  )}
                  weight="fill"
                  size={16}
                />
              </>
            )}
          </div>

          <div className="min-w-0 flex items-center gap-3">
            {resolvedArtworkUrl ? (
              <img
                src={resolvedArtworkUrl}
                alt=""
                aria-hidden
                className="size-10 shrink-0 rounded object-cover bg-muted ring-1 ring-foreground/10"
              />
            ) : null}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <div
                  className={cn(
                    'font-bold truncate text-base',
                    isActive ? 'text-green-500' : 'text-foreground/90 group-hover:text-foreground',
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
              <div className="text-xs font-medium text-muted-foreground/85 group-hover:text-muted-foreground">
                {artists?.length ? artists.map((a) => a.name).join(', ') : UNKNOWN_ARTIST_LABEL}
              </div>
            </div>
          </div>

          <div className="text-sm font-bold text-muted-foreground/85 tabular-nums group-hover:text-foreground/80">
            {formatDuration(duration)}
          </div>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-48">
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
