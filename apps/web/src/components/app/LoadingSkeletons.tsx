import { Skeleton } from '@/components/ui/skeleton';
import { MEDIA_GRID_CLASS } from '@/lib/media-grid';
import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

interface LoadingRegionProps {
  /** Announced to screen readers; the placeholder shapes themselves are hidden from them. */
  label: string;
  className?: string;
  children: ReactNode;
}

function LoadingRegion({ label, className, children }: LoadingRegionProps) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{label}</span>
      <div aria-hidden className="contents">
        {children}
      </div>
    </div>
  );
}

interface CardGridSkeletonProps {
  label: string;
  count?: number;
  shape?: 'square' | 'circle';
  className?: string;
}

/** Placeholder for grids of albums, artists, playlists and genres. */
export function CardGridSkeleton({
  label,
  count = 12,
  shape = 'square',
  className,
}: CardGridSkeletonProps) {
  return (
    <LoadingRegion label={label} className={cn(MEDIA_GRID_CLASS, 'w-full p-4', className)}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="space-y-3">
          <Skeleton
            className={cn(
              'aspect-square w-full',
              shape === 'circle' ? 'rounded-full' : 'rounded-lg',
            )}
          />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </LoadingRegion>
  );
}

/** Placeholder for plain lists of links, e.g. genres on phones. */
export function ListSkeleton({
  label,
  count = 8,
  className,
}: {
  label: string;
  count?: number;
  className?: string;
}) {
  return (
    <LoadingRegion label={label} className={cn('flex w-full flex-col gap-1', className)}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-11 w-full rounded-lg" />
      ))}
    </LoadingRegion>
  );
}

/** Placeholder for album, artist and playlist pages: cover, title and a track list. */
export function DetailPageSkeleton({ label }: { label: string }) {
  return (
    <LoadingRegion label={label} className="flex w-full flex-col gap-8 p-4">
      <div className="flex flex-col items-center gap-6 md:flex-row md:items-end">
        <Skeleton className="size-36 shrink-0 rounded-lg sm:size-56" />
        <div className="flex w-full flex-col items-center gap-3 md:items-start">
          <Skeleton className="h-8 w-2/3 max-w-sm" />
          <Skeleton className="h-4 w-1/3 max-w-48" />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded-lg" />
        ))}
      </div>
    </LoadingRegion>
  );
}
