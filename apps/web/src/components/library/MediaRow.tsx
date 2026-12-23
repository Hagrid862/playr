import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu';
import { cn } from '@/lib/utils';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

/** One line of an album or artist list; the dense counterpart of `MediaCard`. */
export function MediaRow({
  link,
  title,
  subtitle,
  meta,
  coverUrl,
  coverStyle = 'square',
  placeholderIcon,
  contextMenu,
}: {
  link: string;
  title: string;
  subtitle: ReactNode;
  /** Short fact at the end of the row, e.g. the year. */
  meta?: ReactNode;
  coverUrl: string | undefined;
  coverStyle?: 'circle' | 'square';
  placeholderIcon: ReactNode;
  /** Right-click menu content (wrapped in `ContextMenuContent`). */
  contextMenu?: ReactNode;
}) {
  const row = (
    <Link
      to={link}
      className="flex min-w-0 items-center gap-3 rounded-lg p-2 transition-colors hover:bg-muted/30 active:bg-muted/45"
    >
      <div
        className={cn(
          'flex size-12 shrink-0 items-center justify-center overflow-hidden bg-muted',
          coverStyle === 'circle' ? 'rounded-full' : 'rounded',
        )}
      >
        {coverUrl ? (
          <img src={coverUrl} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          placeholderIcon
        )}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-semibold">{title}</h3>
        <div className="truncate text-xs text-muted-foreground">{subtitle}</div>
      </div>
      {meta ? (
        <div className="shrink-0 text-xs text-muted-foreground tabular-nums">{meta}</div>
      ) : null}
    </Link>
  );

  if (!contextMenu) return row;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{row}</ContextMenuTrigger>
      <ContextMenuContent className="w-48">{contextMenu}</ContextMenuContent>
    </ContextMenu>
  );
}
