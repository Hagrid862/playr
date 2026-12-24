import { SongCard } from '@/components/library/SongCard';
import { usePlaylistEditDraft } from '@/components/playlists/playlist-edit-draft.context';
import { getTrackAudioState } from '@/lib/library/trackAudioState';
import { cn } from '@/lib/utils';
import {
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Button } from '@/components/ui/button';
import { DotsSixVerticalIcon, XCircleIcon } from '@phosphor-icons/react';
import type { LibraryPlaylistTrackRow } from './playlist-edit-draft.context';
import { sortableCollision } from '@/lib/sortable-collision';

function SortablePlaylistTrackRow({
  row,
  index,
  onRemove,
}: {
  row: LibraryPlaylistTrackRow;
  index: number;
  onRemove: (trackId: string) => void;
}) {
  const track = row.track;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: track.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
  };

  const { isProcessing, isFailed } = getTrackAudioState(track);
  const trackArtworkUrl =
    track.album?.cover?.url != null && track.album.cover.url !== ''
      ? track.album.cover.url
      : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn('flex items-stretch gap-1 rounded-xl', isDragging && 'z-10')}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="flex w-8 sm:w-10 pointer-coarse:w-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-muted-foreground/85 hover:text-foreground/80 active:cursor-grabbing"
        aria-label="Reorder track"
      >
        <DotsSixVerticalIcon size={22} weight="bold" />
      </button>
      <div className="min-w-0 flex-1">
        <SongCard
          id={track.id}
          trackNumber={index + 1}
          title={track.title}
          artists={track.artists}
          duration={track.duration}
          explicit={track.explicit}
          isProcessing={isProcessing}
          isFailed={isFailed}
          artworkUrl={trackArtworkUrl}
          artworkPlaceholder
          compact
        />
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-9 shrink-0 self-center text-muted-foreground/85 hover:text-destructive pointer-coarse:size-11"
        aria-label={`Remove ${track.title} from playlist`}
        onClick={() => onRemove(track.id)}
      >
        <XCircleIcon size={20} />
      </Button>
    </div>
  );
}

export function PlaylistEditTrackList() {
  const { orderedTrackRows, draftTrackIds, reorderTracksFromDragEnd, removeTrack } =
    usePlaylistEditDraft();

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    reorderTracksFromDragEnd(event);
  };

  if (orderedTrackRows.length === 0) {
    return (
      <div className="py-12 flex flex-col items-center justify-center border border-dashed border-border/40 rounded-xl bg-surface/10 mx-6">
        <p className="text-muted-foreground text-sm font-medium">No tracks in this playlist yet.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 px-0 md:px-2">
      <div className="flex items-center justify-between px-2 sm:px-6 md:px-8">
        <h3 className="heading-section text-foreground">Tracks</h3>
      </div>
      <div className="sm:px-6 md:px-8">
        {/* The same columns as the rows: handle, number, title, time, remove */}
        <div className="flex items-center gap-1 py-2 text-xs font-medium text-muted-foreground border-b border-foreground/5 mb-2">
          <div className="w-8 sm:w-10 pointer-coarse:w-11 shrink-0" />
          <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-4 px-2 sm:grid-cols-[3rem_minmax(0,1fr)_auto] sm:px-4">
            <div className="text-center max-sm:hidden">#</div>
            <div>Title</div>
            <div className="max-sm:hidden">Time</div>
          </div>
          <div className="w-9 pointer-coarse:w-11 shrink-0" />
        </div>
        <DndContext
          sensors={sensors}
          collisionDetection={sortableCollision}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={draftTrackIds} strategy={verticalListSortingStrategy}>
            <div className="flex flex-col gap-1">
              {orderedTrackRows.map((row, i) => (
                <SortablePlaylistTrackRow
                  key={row.track.id}
                  row={row}
                  index={i}
                  onRemove={removeTrack}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      </div>
    </div>
  );
}
