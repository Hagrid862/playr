import { ReactNode } from 'react';
import { Button } from '../ui/button';
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { useBackNavigation } from '@/hooks/use-back-navigation';
import { cn } from '@/lib/utils.ts';

interface SubHeaderProps {
  title: string | ReactNode;
  actions?: ReactNode;
  search?: ReactNode;
  children?: ReactNode;
  showBackButton?: boolean;
  onBackClick?: () => void;
  actionsAlignment?: 'left' | 'space-between';
}

export function SubHeader({
  title,
  actions,
  search,
  children,
  showBackButton = false,
  onBackClick,
  actionsAlignment = 'left',
}: SubHeaderProps) {
  const goBack = useBackNavigation();

  return (
    // Actions drop to their own line only when they would leave the title under 9rem; a long title
    // wraps beside them instead.
    <div
      data-testid="sub-header"
      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 h-min mb-4"
    >
      <div className="flex min-w-0 flex-[1_1_9rem] items-center gap-2 lg:gap-4">
        {showBackButton && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onBackClick ?? goBack}
            // The negative margin lines the arrow up with the page, not the larger touch box.
            className="shrink-0 h-7 w-7 pointer-coarse:size-11 pointer-coarse:-ml-3"
            data-testid="sub-header-back"
            aria-label="Go back"
          >
            <ArrowLeftIcon size={16} />
          </Button>
        )}
        {/* An open search field shrinks before the title disappears. */}
        <div className="flex items-center gap-3 min-w-0 has-[input]:[&>h2]:min-w-24">
          {typeof title === 'string' ? (
            <h2
              className="heading-section text-foreground line-clamp-2 min-w-0 wrap-break-word"
              data-testid="sub-header-title"
            >
              {title}
            </h2>
          ) : (
            <div data-testid="sub-header-title-custom">{title}</div>
          )}
          {search && (
            <div
              // The per-page search is off on phones and touch screens, so it takes no room there.
              className="min-w-8 max-md:hidden pointer-coarse:hidden [&_[data-testid=compact-search]>div:first-child]:max-w-full"
              data-testid="sub-header-search"
            >
              {search}
            </div>
          )}
        </div>
      </div>

      <div
        className={cn(
          'ml-auto flex max-w-full items-center gap-2 empty:hidden pointer-coarse:[&_a]:h-11 pointer-coarse:[&_button]:h-11',
          { 'justify-content': actionsAlignment === 'space-between' },
        )}
        data-testid="sub-header-actions"
      >
        {actions}
        {children}
      </div>
    </div>
  );
}
