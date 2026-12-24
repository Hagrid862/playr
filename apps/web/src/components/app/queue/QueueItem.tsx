import { Button } from '@/components/ui/button';
import { UNKNOWN_ARTIST_LABEL } from '@/lib/display-constants';
import { cn } from '@/lib/utils';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { DotsSixVerticalIcon, MusicNotesIcon, PlayIcon, TrashIcon } from '@phosphor-icons/react';
import type { QueueItem } from '@repo/contracts';
import { motion } from 'framer-motion';
import React from 'react';
import { clickableFocusClass, clickableProps } from '@/lib/clickable-props';

export interface QueueItemProps {
  track: QueueItem;
  onPlay: (track: QueueItem) => void;
  onRemove: (uniqueId: string, event: React.MouseEvent) => void;
  /** When true, disables hover effects (e.g. when another item is being dragged) */
  isDragActive?: boolean;
}

/** Renders the overlay preview for drag - no useSortable (rendered outside SortableContext) */
export function QueueItemOverlay({ track }: { track: QueueItem }) {
  return (
    <div>
      <div
        className="group flex items-center gap-2 p-2 rounded-md opacity-50 bg-muted/80 transition-colors cursor-grabbing"
        style={{ transform: 'scale(0.85)', transformOrigin: 'center center' }}
      >
        <div className="relative h-10 w-10 shrink-0 rounded-md overflow-hidden bg-muted">
          {track.track?.albumArt ? (
            <img
              src={track.track?.albumArt}
              alt={track.track?.title}
              className="h-full w-full object-cover opacity-80"
            />
          ) : (
            <div className="h-full w-full flex items-center justify-center opacity-80">
              <MusicNotesIcon className="text-foreground/20" size={16} />
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-foreground/60 truncate">
            {track.track?.title}
          </div>
          <div className="text-xs text-foreground/40 truncate">
            {track.track?.artists?.join(', ') || UNKNOWN_ARTIST_LABEL}
          </div>
        </div>
      </div>
    </div>
  );
}

export function QueueItem({ track, onPlay, onRemove, isDragActive = false }: QueueItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: track.queueId,
  });

  const style = {
    transform: isDragging ? undefined : CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 1 : 0,
    opacity: isDragging ? 0.2 : 1,
  };

  const hoverDisabled = isDragActive || isDragging;

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.2 } }}
      ref={setNodeRef}
      style={style}
      className={cn(
        'group flex items-center gap-2 p-2 rounded-md transition-colors cursor-pointer',
        clickableFocusClass,
        !hoverDisabled && 'hover:bg-foreground/5',
      )}
      {...clickableProps(() => onPlay(track))}
    >
      <div
        {...attributes}
        {...listeners}
        className={cn(
          // `touch-none`: a finger on the handle drags the row instead of scrolling the list
          'text-foreground/20 cursor-grab active:cursor-grabbing p-1 -ml-1 touch-none',
          'pointer-coarse:flex pointer-coarse:size-11 pointer-coarse:shrink-0 pointer-coarse:items-center pointer-coarse:justify-center pointer-coarse:text-foreground/70',
          !hoverDisabled && 'hover:text-foreground/50',
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <DotsSixVerticalIcon size={20} weight="bold" />
      </div>

      <div className="relative h-10 w-10 shrink-0 rounded-md overflow-hidden bg-muted">
        {track.track?.albumArt ? (
          <img
            src={track.track?.albumArt}
            alt={track.track?.title}
            className={cn(
              'h-full w-full object-cover transition-opacity',
              !hoverDisabled && 'group-hover:opacity-40',
            )}
          />
        ) : (
          <div
            className={cn(
              'h-full w-full flex items-center justify-center transition-opacity',
              !hoverDisabled && 'group-hover:opacity-40',
            )}
          >
            <MusicNotesIcon className="text-foreground/20" size={16} />
          </div>
        )}
        <div
          className={cn(
            'absolute inset-0 flex items-center justify-center transition-opacity opacity-0',
            !hoverDisabled && 'group-hover:opacity-100',
          )}
        >
          <PlayIcon weight="fill" className="text-foreground" size={16} />
        </div>
      </div>
      <div className="flex-1 min-w-0">
        <div
          className={cn(
            'text-sm font-medium text-foreground/90 truncate',
            !hoverDisabled && 'group-hover:text-foreground',
          )}
        >
          {track.track?.title}
        </div>
        <div className="text-xs text-foreground/50 truncate">
          {track.track?.artists?.join(', ') || UNKNOWN_ARTIST_LABEL}
        </div>
      </div>
      <Button
        aria-label="Remove from queue"
        variant="ghost"
        size="icon"
        className={cn(
          'h-8 w-8 text-foreground/20 transition-all opacity-0 focus-visible:opacity-100',
          // Touch screens cannot hover, so the button they would hit has to be visible.
          'pointer-coarse:size-11 pointer-coarse:opacity-100 pointer-coarse:text-foreground/60',
          !hoverDisabled &&
            'group-hover:opacity-100 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-400/10',
        )}
        onClick={(e) => onRemove(track.queueId, e)}
      >
        <TrashIcon />
      </Button>
    </motion.div>
  );
}
