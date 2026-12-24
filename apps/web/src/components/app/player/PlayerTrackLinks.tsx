import { useLibraryTrack } from '@/hooks/api/library-tracks/useLibraryTrack';
import { UNKNOWN_ALBUM_LABEL, UNKNOWN_ARTIST_LABEL } from '@/lib/display-constants';
import { cn } from '@/lib/utils';
import type { PlaybackTrack } from '@repo/contracts';
import { Link } from '@tanstack/react-router';

const LINK_CLASS =
  'min-w-0 rounded-sm wrap-anywhere underline-offset-4 decoration-foreground/30 outline-none hover:underline hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:underline';
/** A row per link kind, so that each keeps its own 44px touch target. */
const ROW_CLASS = 'flex min-w-0 items-center pointer-coarse:min-h-11';
const TOUCH_LINK_CLASS =
  'pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:items-center';

/** Artists and album of the playing track, each leading to its page. */
export function PlayerTrackLinks({
  track,
  onNavigate,
}: {
  track: PlaybackTrack | null;
  onNavigate: () => void;
}) {
  // The playback state only carries artist names; their ids come from the track itself.
  const { data } = useLibraryTrack(track?.trackId);
  const details = data?.data;

  const artists = details?.artists;
  const artistNames = track?.artists?.join(', ') || UNKNOWN_ARTIST_LABEL;
  // Without an album the playback track carries its own id in `albumId`
  const albumId =
    details?.albumId ?? (track && track.albumId !== track.trackId ? track.albumId : undefined);
  const albumName = track && track.albumName !== UNKNOWN_ALBUM_LABEL ? track.albumName : null;

  return (
    <div className="mt-1.5 pointer-coarse:mt-0 short:flex short:flex-wrap short:items-center short:gap-x-4 text-foreground/70 font-medium text-[clamp(0.875rem,2.5vw,1rem)]">
      {artists?.length ? (
        <ul className="flex flex-wrap items-center gap-x-1.5 pointer-coarse:gap-x-4">
          {artists.map((artist, index) => (
            <li key={artist.id} className={ROW_CLASS}>
              <Link
                to="/app/library/artists/$id"
                params={{ id: artist.id }}
                className={cn(LINK_CLASS, TOUCH_LINK_CLASS)}
                onClick={onNavigate}
              >
                {artist.name}
              </Link>
              {/* Touch screens underline each name, which already sets them apart */}
              {index < artists.length - 1 && <span className="pointer-coarse:hidden">,</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className={cn(ROW_CLASS, 'wrap-anywhere')}>{artistNames}</p>
      )}
      {albumId && albumName && (
        <div className={ROW_CLASS}>
          <Link
            to="/app/library/albums/$id"
            params={{ id: albumId }}
            className={cn(LINK_CLASS, TOUCH_LINK_CLASS, 'text-[0.875em]')}
            onClick={onNavigate}
          >
            {albumName}
          </Link>
        </div>
      )}
    </div>
  );
}
