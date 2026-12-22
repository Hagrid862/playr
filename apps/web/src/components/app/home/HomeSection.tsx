import { CardGridSkeleton } from '@/components/app/LoadingSkeletons';
import { Button } from '@/components/ui/button';
import { Link } from '@tanstack/react-router';
import { useRef, useState, type ReactNode } from 'react';

export type HomeListPath =
  | '/app/playlists'
  | '/app/library/albums'
  | '/app/library/songs'
  | '/app/library/artists';

interface HomeSectionProps {
  title: string;
  /** Plural noun used in the loading, error and "view all" labels, e.g. "albums". */
  noun: string;
  /** Full list behind the limited set of cards, where there is one. */
  viewAllTo?: HomeListPath;
  isLoading: boolean;
  isError?: boolean;
  isEmpty: boolean;
  onRetry?: () => void;
  children: ReactNode;
}

export function HomeSection({
  title,
  noun,
  viewAllTo,
  isLoading,
  isError,
  isEmpty,
  onRetry,
  children,
}: HomeSectionProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [hasRetried, setHasRetried] = useState(false);

  // After a retry the section stays even when empty, so the focused heading is not removed.
  if (isEmpty && !isLoading && !isError && !hasRetried) return null;

  const retry = () => {
    // The button is replaced by the loading state; keep focus inside the section.
    headingRef.current?.focus();
    setHasRetried(true);
    onRetry?.();
  };

  const renderBody = () => {
    if (isLoading) {
      return (
        <CardGridSkeleton label={`Loading ${noun}…`} count={6} className="p-0 sm:grid-cols-3" />
      );
    }

    if (isError) {
      return (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4"
        >
          <p className="text-sm text-foreground">Couldn&apos;t load your {noun}.</p>
          <Button
            variant="outline"
            className="min-h-11"
            onClick={retry}
            aria-label={`Try again to load ${noun}`}
          >
            Try again
          </Button>
        </div>
      );
    }

    if (isEmpty) {
      return <p className="text-sm text-muted-foreground">No {noun} yet.</p>;
    }

    return children;
  };

  return (
    <section className="px-4">
      <div className="mb-2 flex items-center justify-between gap-4">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="heading-section rounded-md text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {title}
        </h2>
        {viewAllTo && (
          <Link
            to={viewAllTo}
            aria-label={`View all ${noun}`}
            className="inline-flex min-h-11 shrink-0 items-center rounded-md px-2 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            View all
          </Link>
        )}
      </div>
      {renderBody()}
    </section>
  );
}
