import { SONG_ROW_ACTIONS_SPACE_CLASS, SONG_ROW_COLUMNS_CLASS } from '@/lib/song-row-layout';
import { cn } from '@/lib/utils';

/** Column names above a list of `SongCard` rows, on the same columns as the rows. */
export function SongListHeader() {
  return (
    <div
      className={cn(
        'mb-2 grid border-b border-foreground/5 py-2 text-xs font-medium text-muted-foreground',
        SONG_ROW_COLUMNS_CLASS,
        SONG_ROW_ACTIONS_SPACE_CLASS,
      )}
    >
      <div className="text-center">#</div>
      <div>Title</div>
      <div className="sm:pr-2">Time</div>
    </div>
  );
}
