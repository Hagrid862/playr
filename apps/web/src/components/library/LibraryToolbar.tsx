import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

/** Filters on the left, sorting and view on the right; wraps onto two lines on phones. */
export function LibraryToolbar({
  filters,
  children,
  className,
}: {
  filters?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-testid="library-toolbar"
      className={cn('flex flex-wrap items-center justify-between gap-2 px-2', className)}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">{filters}</div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}
