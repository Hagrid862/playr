import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

interface DetailHeaderProps {
  /** What the page is about, e.g. "Playlist", "EP" or "Private Artist". */
  kind: string;
  title: string;
  /** Short facts shown after `kind`; empty ones are skipped. */
  facts?: ReactNode[];
  /** Line under the title, e.g. the album's artists. */
  subtitle?: ReactNode;
  /** Cover, avatar or fallback icon that fills the artwork frame. */
  artwork: ReactNode;
  artworkShape?: 'square' | 'circle';
  /** Image repeated as a soft glow behind square artwork. */
  glowUrl?: string;
  /** Wide image above the header (artists). */
  banner?: ReactNode;
}

/** Header shared by the album, artist and playlist pages. */
export function DetailHeader({
  kind,
  title,
  facts = [],
  subtitle,
  artwork,
  artworkShape = 'square',
  glowUrl,
  banner,
}: DetailHeaderProps) {
  const shownFacts = facts.filter(Boolean);
  const line = [
    <span className="text-primary">{kind}</span>,
    ...shownFacts.map((fact) => <span className="text-muted-foreground">{fact}</span>),
  ];

  return (
    <header
      data-testid="detail-header"
      className={cn('relative w-full', banner ? 'mt-4' : 'mt-6 sm:mt-8')}
    >
      {banner ? <div className="px-2">{banner}</div> : null}
      <div
        className={cn(
          'relative z-10 flex flex-col items-center gap-6 px-4 sm:gap-8 sm:px-6 md:flex-row md:items-end',
          banner && '-mt-16 sm:-mt-20 md:-mt-24',
        )}
      >
        <div className="relative shrink-0">
          {glowUrl ? (
            <img
              src={glowUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 size-36 sm:size-56 rounded-xl object-cover blur-lg opacity-35 scale-100 translate-y-4 saturate-150 pointer-events-none"
            />
          ) : null}
          <div
            className={cn(
              'relative flex size-36 sm:size-56 shrink-0 items-center justify-center overflow-hidden border border-foreground/10 bg-muted shadow-xl',
              artworkShape === 'circle' ? 'rounded-full' : 'rounded-lg',
            )}
          >
            {artwork}
          </div>
        </div>

        <div className="w-full min-w-0 flex-1 pb-2 text-center md:text-left">
          <div className="mb-1 flex flex-wrap items-center justify-center md:justify-start gap-x-2 text-xs font-semibold">
            {line.map((item, i) => (
              // The separator stays with the item before it, so no line starts with one.
              <span key={i} className="flex min-w-0 items-center gap-x-2">
                {item}
                {i < line.length - 1 ? (
                  <span className="text-muted-foreground/85" aria-hidden="true">
                    -
                  </span>
                ) : null}
              </span>
            ))}
          </div>
          {/* WebKit does not centre a line it cuts short, so only the left-aligned layout
              stops at two lines; a phone held sideways shows all of it. */}
          <h2 className="heading-page mb-1 line-clamp-6 max-w-2xl break-words text-foreground md:line-clamp-2 short:line-clamp-none">
            {title}
          </h2>
          {subtitle ? (
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-1.5 pointer-coarse:gap-x-4 text-sm font-medium text-muted-foreground">
              {subtitle}
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
