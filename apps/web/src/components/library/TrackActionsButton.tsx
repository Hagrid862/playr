import { cn } from '@/lib/utils';
import { DotsThreeIcon } from '@phosphor-icons/react';
import type { MouseEvent } from 'react';

/** Opens the context menu around the button, so there is only one list of actions per row. */
function openContextMenu(event: MouseEvent<HTMLButtonElement>) {
  // The row underneath must not start playing.
  event.stopPropagation();
  const button = event.currentTarget;
  const { left, bottom } = button.getBoundingClientRect();
  button.dispatchEvent(
    new window.MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: left,
      clientY: bottom,
    }),
  );
}

/**
 * Visible way into a track's menu on touch screens, where otherwise only a long press opens it.
 * Must sit inside the `ContextMenuTrigger` of that menu.
 */
export function TrackActionsButton({ title, className }: { title: string; className?: string }) {
  return (
    <button
      type="button"
      aria-label={`More actions for ${title}`}
      aria-haspopup="menu"
      onClick={openContextMenu}
      className={cn(
        'hidden size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none pointer-coarse:flex active:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      <DotsThreeIcon className="size-5" weight="bold" aria-hidden />
    </button>
  );
}
