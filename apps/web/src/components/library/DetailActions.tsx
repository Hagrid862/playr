import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { DotsThreeIcon, PlayIcon, ShuffleIcon } from '@phosphor-icons/react';
import type { ComponentProps, ReactNode } from 'react';

const mainButtonClass =
  'h-10 sm:h-12 pointer-coarse:min-h-11 rounded-lg gap-1.5 sm:gap-2 px-5 max-[359px]:px-3 sm:px-8 text-sm sm:text-base font-bold active:scale-98 transition-all';

const iconButtonClass =
  'size-9 sm:size-10 pointer-coarse:min-h-11 pointer-coarse:min-w-11 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 active:scale-98 transition-all';

/** Square icon button placed next to the overflow menu (favorite, pin, share). */
export function DetailIconButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={cn(iconButtonClass, className)}
      {...props}
    />
  );
}

interface DetailActionsProps {
  /** Playback variant: renders Play (and Shuffle when `onShuffle` is given). */
  onPlay?: () => void;
  onShuffle?: () => void;
  playDisabled?: boolean;
  /** `DetailIconButton`s shown before the overflow menu. */
  children?: ReactNode;
  /** Overflow menu items; no menu is rendered without them. */
  menu?: ReactNode;
  menuLabel?: string;
}

/** Action row under `DetailHeader`. */
export function DetailActions({
  onPlay,
  onShuffle,
  playDisabled,
  children,
  menu,
  menuLabel = 'More options',
}: DetailActionsProps) {
  return (
    <div data-testid="detail-actions" className="flex flex-wrap items-center gap-2 sm:gap-3">
      {onPlay ? (
        <Button
          type="button"
          size="lg"
          className={cn(
            mainButtonClass,
            'bg-primary text-primary-foreground shadow-md hover:shadow-primary/20 active:shadow-primary/35',
          )}
          disabled={playDisabled}
          onClick={onPlay}
        >
          <PlayIcon weight="fill" size={18} className="sm:size-5" /> Play
        </Button>
      ) : null}
      {onShuffle ? (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className={cn(
            mainButtonClass,
            'border-border bg-surface/20 backdrop-blur-md hover:bg-muted/40',
          )}
          disabled={playDisabled}
          onClick={onShuffle}
        >
          <ShuffleIcon weight="bold" size={18} className="sm:size-5" /> Shuffle
        </Button>
      ) : null}
      <div className="flex items-center gap-0.5 sm:gap-1 ml-auto md:ml-2">
        {children}
        {menu ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <DetailIconButton aria-label={menuLabel}>
                <DotsThreeIcon size={20} className="sm:size-6" weight="bold" />
              </DetailIconButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56 pointer-coarse:[&_[role^=menuitem]]:min-h-11">
              {menu}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </div>
  );
}
