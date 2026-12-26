import { cn } from '@/lib/utils';
import type { Icon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: Icon;
  title: string;
  description?: ReactNode;
  /** Buttons that lead out of the empty state, e.g. clearing filters. */
  children?: ReactNode;
  className?: string;
  'data-testid'?: string;
}

/** Shown when a list has nothing to display: an empty library or a search without results. */
export function EmptyState({
  icon: IconComponent,
  title,
  description,
  children,
  className,
  'data-testid': testId,
}: EmptyStateProps) {
  return (
    <div
      data-testid={testId}
      className={cn(
        // Shorter on phones, so the button under the text stays above the player.
        'flex min-h-80 flex-col items-center justify-center rounded-xl p-6 text-center sm:min-h-[400px] sm:p-12',
        className,
      )}
    >
      <div className="mb-6 rounded-full bg-muted/50 p-6 ring-1 ring-foreground/5">
        <IconComponent className="size-12 text-muted-foreground" weight="duotone" />
      </div>
      <h3 className="heading-section mb-2 text-foreground">{title}</h3>
      {description ? (
        <p className="max-w-sm text-muted-foreground leading-relaxed">{description}</p>
      ) : null}
      {children ? (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 pointer-coarse:*:min-h-11">
          {children}
        </div>
      ) : null}
    </div>
  );
}
