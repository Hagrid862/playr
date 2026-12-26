import { DiscIcon, MusicNotesIcon, PlaylistIcon, UserIcon } from '@phosphor-icons/react';

/** The one placeholder icon of each kind of thing, for a missing cover or avatar. */
export const ENTITY_ICONS = {
  album: DiscIcon,
  artist: UserIcon,
  playlist: PlaylistIcon,
  track: MusicNotesIcon,
} as const;
