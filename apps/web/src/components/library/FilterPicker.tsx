import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';
import { CaretDownIcon, CheckIcon, XIcon } from '@phosphor-icons/react';
import { useState } from 'react';

export type FilterOption = { id: string; name: string };

/** Lowercase without diacritics, so "lodz" finds "Łódź". */
function foldForSearch(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replaceAll('ł', 'l');
}

/** A filter with a searchable list of choices and a button that clears it. */
export function FilterPicker({
  label,
  options,
  value,
  onChange,
  isLoading,
  isError,
  onRetry,
  onOpenChange,
}: {
  /** What is filtered by, e.g. "Genre". */
  label: string;
  options: FilterOption[];
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  isLoading?: boolean;
  /** The choices could not be loaded, in part or at all. */
  isError?: boolean;
  onRetry?: () => void;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find((option) => option.id === value);
  const needle = foldForSearch(query.trim());
  const shown = needle
    ? options.filter((option) => foldForSearch(option.name).includes(needle))
    : options;

  const changeOpen = (next: boolean) => {
    setOpen(next);
    setQuery('');
    onOpenChange?.(next);
  };

  const choose = (next: string | undefined) => {
    onChange(next);
    changeOpen(false);
  };

  return (
    <div className="flex min-w-0 max-w-full items-center">
      <Popover open={open} onOpenChange={changeOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant={value ? 'secondary' : 'outline'}
            className={cn(
              'h-9 min-w-0 max-w-56 gap-1.5 rounded-lg border-foreground/10 text-xs pointer-coarse:h-11',
              value && 'rounded-r-none',
            )}
            aria-label={
              selected ? `${label}: ${selected.name}` : `Filter by ${label.toLowerCase()}`
            }
          >
            <span className="truncate">{selected?.name ?? label}</span>
            <CaretDownIcon size={12} className="shrink-0 opacity-60" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 max-w-[calc(100vw-2rem)]">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${label.toLowerCase()}…`}
            aria-label={`Search ${label.toLowerCase()}`}
          />
          <div className="flex max-h-64 flex-col overflow-y-auto custom-scrollbar">
            {shown.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={option.id === value}
                onClick={() => choose(option.id)}
                className="flex min-h-9 pointer-coarse:min-h-11 items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left hover:bg-muted/60"
              >
                <span className="min-w-0 break-words">{option.name}</span>
                {option.id === value ? <CheckIcon size={14} className="shrink-0" /> : null}
              </button>
            ))}
            {isLoading ? (
              <div className="flex justify-center py-2">
                <Spinner className="size-4" />
              </div>
            ) : isError ? (
              <div role="alert" className="flex items-center justify-between gap-2 px-2 py-2">
                <p className="text-destructive">Could not load {label.toLowerCase()}s.</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0 pointer-coarse:min-h-11"
                  onClick={onRetry}
                >
                  Try again
                </Button>
              </div>
            ) : shown.length === 0 ? (
              <p className="px-2 py-2 text-muted-foreground">No matches</p>
            ) : null}
          </div>
        </PopoverContent>
      </Popover>
      {value ? (
        <Button
          type="button"
          variant="secondary"
          size="icon"
          aria-label={`Clear ${label.toLowerCase()} filter`}
          className="h-9 w-8 shrink-0 rounded-lg rounded-l-none pointer-coarse:h-11 pointer-coarse:w-11"
          onClick={() => onChange(undefined)}
        >
          <XIcon size={12} />
        </Button>
      ) : null}
    </div>
  );
}
