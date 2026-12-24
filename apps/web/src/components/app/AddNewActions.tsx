import { SubHeader } from '@/components/app/SubHeader';
import { clickableFocusClass } from '@/lib/clickable-props';
import { cn } from '@/lib/utils';
import { ENTITY_ICONS } from '@/lib/entity-icons';
import { CaretRightIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';

const ACTIONS = [
  {
    title: 'Album',
    description: 'Upload songs as a new album',
    icon: ENTITY_ICONS.album,
    to: '/app/library/albums/create',
  },
  {
    title: 'Artist',
    description: 'Create an artist profile',
    icon: ENTITY_ICONS.artist,
    to: '/app/library/artists/create',
  },
  {
    title: 'Playlist',
    description: 'Collect songs from your library',
    icon: ENTITY_ICONS.playlist,
    to: '/app/playlists/create',
  },
] as const;

/** Short list of what can be added to the library. */
export function AddNewActions() {
  return (
    <div className="flex flex-col h-full w-full">
      <SubHeader title="New" />
      <ul className="mx-auto flex w-full max-w-xl flex-col gap-2 px-4 pt-2">
        {ACTIONS.map(({ title, description, icon: ActionIcon, to }) => (
          <li key={title}>
            <Link
              to={to}
              className={cn(
                clickableFocusClass,
                'flex items-center gap-4 rounded-xl border border-border/60 bg-surface/40 px-4 py-3 transition-colors hover:bg-muted/40',
              )}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <ActionIcon size={22} weight="duotone" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-foreground">{title}</span>
                <span className="block text-sm text-muted-foreground">{description}</span>
              </span>
              <CaretRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
