import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { SortAscendingIcon, SortDescendingIcon } from '@phosphor-icons/react';

export type SortDirection = 'asc' | 'desc';

interface SortControlProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T;
  /** The direction the list is actually in, also when the user has not chosen one. */
  direction: SortDirection;
  onValueChange: (value: T) => void;
  onDirectionChange: (direction: SortDirection) => void;
  /** E.g. while the list is in its default order, which has no direction. */
  directionDisabled?: boolean;
  className?: string;
  triggerClassName?: string;
}

/** Sort field and direction, shared by the search results and the song list. */
export function SortControl<T extends string>({
  options,
  value,
  direction,
  onValueChange,
  onDirectionChange,
  directionDisabled,
  className,
  triggerClassName,
}: SortControlProps<T>) {
  const DirectionIcon = direction === 'desc' ? SortDescendingIcon : SortAscendingIcon;

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <Select value={value} onValueChange={(next) => onValueChange(next as T)}>
        <SelectTrigger
          aria-label="Sort by"
          className={cn(
            'w-32 h-9 rounded-lg border-foreground/10 bg-surface text-xs pointer-coarse:data-[size=default]:h-11',
            triggerClassName,
          )}
        >
          <SelectValue placeholder="Sort by" />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        type="button"
        aria-label={direction === 'desc' ? 'Sort ascending' : 'Sort descending'}
        variant="outline"
        size="icon"
        className="h-9 w-9 shrink-0 rounded-lg border-foreground/10 pointer-coarse:size-11"
        disabled={directionDisabled}
        onClick={() => onDirectionChange(direction === 'desc' ? 'asc' : 'desc')}
      >
        <DirectionIcon size={16} />
      </Button>
    </div>
  );
}
