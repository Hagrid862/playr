import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { SearchViewType } from '@/stores/search-preferences.store';
import { ListIcon, SquaresFourIcon } from '@phosphor-icons/react';

const OPTIONS = [
  { value: 'row', label: 'List view', icon: ListIcon },
  { value: 'grid', label: 'Grid view', icon: SquaresFourIcon },
] as const;

/** Switch between the list and grid layout of results. */
export function ViewToggle({
  value,
  onChange,
  className,
}: {
  value: SearchViewType;
  onChange: (value: SearchViewType) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex h-9 items-center gap-1 rounded-xl border border-foreground/10 bg-surface p-1 pointer-coarse:h-auto pointer-coarse:gap-0 pointer-coarse:p-0',
        className,
      )}
    >
      {OPTIONS.map(({ value: option, label, icon: OptionIcon }) => (
        <Button
          key={option}
          type="button"
          aria-label={label}
          aria-pressed={value === option}
          variant={value === option ? 'secondary' : 'ghost'}
          size="icon"
          className="h-7 w-7 rounded-lg pointer-coarse:size-11"
          onClick={() => onChange(option)}
        >
          <OptionIcon weight={value === option ? 'fill' : 'regular'} size={16} />
        </Button>
      ))}
    </div>
  );
}
