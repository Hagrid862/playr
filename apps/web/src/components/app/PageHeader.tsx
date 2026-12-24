import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { ReactNode } from 'react';
import { SearchInput } from '../search/SearchInput';
import { PlayrLogo } from './PlayrLogo';
import { Button } from '@/components/ui/button';
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { useBackNavigation } from '@/hooks/use-back-navigation';
import { ThemeToggle } from './ThemeToggle';
import { AccountMenu } from './AccountMenu';

export function PageHeader({
  actions,
  hideSearch = false,
  hideMobileSearch = false,
  title,
  description,
  showBackButton,
  onBackClick,
  mobileSearchExpanded = false,
  onMobileSearchToggle,
}: {
  actions?: ReactNode;
  hideSearch?: boolean;
  /** For phone pages that show their own search field. */
  hideMobileSearch?: boolean;
  title?: string;
  description?: string;
  showBackButton?: boolean;
  onBackClick?: () => void;
  mobileSearchExpanded?: boolean;
  onMobileSearchToggle?: () => void;
}) {
  const goBack = useBackNavigation();
  const handleBack = onBackClick ?? goBack;

  const showSearch = !hideSearch && !title;

  return (
    <div
      data-testid="page-header"
      className={cn(
        'flex flex-col py-2 relative z-10 bg-background max-lg:pt-[max(0.75rem,env(safe-area-inset-top,0px))]',
        mobileSearchExpanded && 'max-md:hidden',
      )}
    >
      {/* ── Desktop layout ── */}
      <div className="hidden md:grid grid-cols-[1fr_2fr_1fr] items-center gap-4 px-4">
        {/* Left: Logo/Back Button */}
        <div className="flex items-center gap-2">
          {showBackButton && (
            <Button
              variant="ghost"
              size="icon"
              onClick={handleBack}
              aria-label="Go back"
              className="pointer-coarse:size-11"
            >
              <ArrowLeftIcon />
            </Button>
          )}
          <PlayrLogo className="text-emerald-500 shrink-0" />
        </div>

        {/* Center: Search / Title */}
        <div className="flex flex-col items-center justify-center w-full max-w-xl mx-auto gap-1">
          {title ? (
            <div className="text-center">
              <h1 className="text-lg font-bold">{title}</h1>
              {description && <p className="text-xs text-muted-foreground">{description}</p>}
            </div>
          ) : (
            showSearch && <SearchInput />
          )}
        </div>

        {/* Right: global actions */}
        <div className="flex justify-end items-center gap-2">
          {actions}
          <div className="flex pointer-coarse:[&_button]:size-11 pointer-coarse:[&_button]:text-foreground/70 pointer-coarse:[&_button_svg]:size-5">
            <ThemeToggle />
          </div>
        </div>
      </div>

      {/* ── Mobile layout: hidden when search overlay is open ── */}
      {!mobileSearchExpanded && (
        <div className="md:hidden flex flex-col">
          <div className="flex items-center gap-2 px-4 min-h-11">
            {/* Left side */}
            <div className="flex items-center gap-2 flex-1 min-w-0">
              {showBackButton && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleBack}
                  aria-label="Go back"
                  className="size-11 shrink-0"
                >
                  <ArrowLeftIcon />
                </Button>
              )}
              <PlayrLogo className="text-emerald-500 shrink-0" />
              {title && (
                <div className="truncate min-w-0">
                  <h1 className="text-lg font-bold truncate">{title}</h1>
                  {description && (
                    <p className="text-xs text-muted-foreground truncate">{description}</p>
                  )}
                </div>
              )}
            </div>

            {/* Right side */}
            <div className="flex items-center gap-1 shrink-0">
              {actions}
              {/* One size and tone for every header button, whatever each component picks. */}
              <div className="flex items-center gap-1 [&_button]:size-11 [&_button]:border-transparent [&_button]:bg-transparent [&_button]:text-foreground/70 [&_button_svg]:size-5">
                {showSearch && !hideMobileSearch && (
                  <SearchInput
                    mobile
                    mobileExpanded={false}
                    onMobileToggle={onMobileSearchToggle}
                  />
                )}
                <ThemeToggle />
                <AccountMenu />
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="max-lg:px-4">
        <Separator className="mt-2 mb-2" />
      </div>
    </div>
  );
}
