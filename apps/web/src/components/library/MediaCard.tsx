import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu';
import { ENTITY_ICONS } from '@/lib/entity-icons';
import { cn } from '@/lib/utils';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

export function MediaCard({
  coverUrl,
  title,
  subtitle,
  id,
  link,
  coverStyle = 'square',
  placeholderIcon,
  coverSlot,
  routeParams,
  contextMenu,
  subtitleAlign = 'left',
  onClick,
  as = 'link',
}: {
  coverUrl: string | undefined;
  title: string;
  subtitle: ReactNode;
  id: string;
  link: string;
  coverStyle?: 'circle' | 'square';
  subtitleAlign?: 'left' | 'right';
  placeholderIcon?: ReactNode;
  /** When set, replaces the default cover image / placeholder area. */
  coverSlot?: ReactNode;
  /** Route params for `to` (defaults to `{ id }`). */
  routeParams?: Record<string, string>;
  /** Right-click menu content (wrapped in `ContextMenuContent`). */
  contextMenu?: ReactNode;
  /** Custom click handler for the card. */
  onClick?: (e: React.MouseEvent) => void;
  /** Whether to render as a Link or a div. Defaults to 'link'. */
  as?: 'link' | 'div';
}) {
  const params = routeParams ?? { id };
  const className =
    'group/artist relative block p-2 rounded-lg overflow-hidden transition-all transition-150 transform hover:scale-[1.02] active:scale-[1.00] hover:bg-muted/30 active:bg-muted/45 cursor-pointer';

  const content = (
    <>
      <div
        className={cn(
          'aspect-square w-full overflow-hidden bg-muted',
          coverStyle === 'circle' ? 'rounded-full' : 'rounded',
        )}
      >
        {coverSlot ? (
          coverSlot
        ) : coverUrl ? (
          <img src={coverUrl} alt={title} className="size-full object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center">
            {placeholderIcon ?? (
              <ENTITY_ICONS.album className="size-1/2 text-muted-foreground" weight="duotone" />
            )}
          </div>
        )}
      </div>
      <div className="pt-4">
        {/* Cards are narrow on phones: one line would often leave only the first word. */}
        <h3 className="line-clamp-2 break-words text-sm font-semibold sm:block sm:truncate">
          {title}
        </h3>
        <div
          className={cn(
            'truncate text-xs text-muted-foreground',
            subtitleAlign === 'right' ? 'text-right' : 'text-left',
          )}
        >
          {subtitle ?? 'Unknown'}
        </div>
      </div>
    </>
  );

  const linkEl =
    as === 'link' ? (
      <Link key={id} to={link} params={params} onClick={onClick} className={className}>
        {content}
      </Link>
    ) : (
      <div
        key={id}
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          // Keys from nested links (artist, album) belong to the link, not the card.
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            if (e.key === ' ') e.preventDefault();
            onClick?.(e as unknown as React.MouseEvent);
          }
        }}
        className={className}
      >
        {content}
      </div>
    );

  if (!contextMenu) {
    return linkEl;
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{linkEl}</ContextMenuTrigger>
      <ContextMenuContent className="w-48">{contextMenu}</ContextMenuContent>
    </ContextMenu>
  );
}
