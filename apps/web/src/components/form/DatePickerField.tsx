import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { CalendarIcon } from '@phosphor-icons/react';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useMediaQuery } from '@/hooks/use-media-query';
import { formatDate } from '@/lib/format-time';
import { useId, useState } from 'react';
import { blurAfterClick } from '@/lib/blur-after-click';

/** Too short or too narrow for a month beside the field: it then opens over the page. */
const COMPACT_SCREEN_QUERY = '(max-height: 600px), (max-width: 359px)';

interface DatePickerFieldProps {
  label: string;
  value: Date | undefined;
  error?: string;
  onChange: (date: Date | undefined) => void;
  onBlur: () => void;
  fromYear?: number;
  toYear?: number;
  /** Month to open on while there is no value. Defaults to the current month. */
  emptyMonth?: Date;
}

export function DatePickerField({
  label,
  value,
  error,
  onChange,
  onBlur,
  fromYear = 1900,
  toYear = new Date().getFullYear(),
  emptyMonth,
}: DatePickerFieldProps) {
  const id = useId();
  const isCompactScreen = useMediaQuery(COMPACT_SCREEN_QUERY);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const trigger = (
    <div
      id={id}
      role="button"
      tabIndex={0}
      // The outline variant's dark border wins over a plain class; this one does not lose.
      aria-invalid={error ? true : undefined}
      className={cn(
        buttonVariants({ variant: 'outline' }),
        'w-full justify-start text-left font-normal pointer-coarse:h-11',
        !value && 'text-muted-foreground',
        error && 'border-destructive focus-visible:ring-destructive/50',
      )}
      onBlur={(e) => blurAfterClick(e.currentTarget, onBlur)}
      onKeyDown={(e) => {
        // A `div` gets no click from the keyboard by itself.
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.currentTarget.click();
        }
      }}
    >
      <CalendarIcon className="size-4 mr-2" />
      {value ? formatDate(value) : <span>Pick a date</span>}
    </div>
  );

  const calendar = (
    <Calendar
      mode="single"
      selected={value}
      onSelect={(date) => {
        onChange(date);
        onBlur();
        setIsDialogOpen(false);
      }}
      captionLayout="dropdown"
      fromYear={fromYear}
      toYear={toYear}
      defaultMonth={value ?? emptyMonth ?? new Date()}
      // Touch: 44px days and month/year pickers. Thinner side padding keeps 7 days on 320px.
      className="pointer-coarse:px-0.5 pointer-coarse:[--cell-size:min(--spacing(11),calc((100vw-0.5rem)/7))] pointer-coarse:[&_.rdp-dropdown\_root]:flex pointer-coarse:[&_.rdp-dropdown\_root]:h-11 pointer-coarse:[&_.rdp-dropdown\_root]:items-center pointer-coarse:[&_.rdp-dropdown\_root]:px-2"
    />
  );

  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {isCompactScreen ? (
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>{trigger}</DialogTrigger>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            // Every week of a month at once: the cells shrink to the screen instead of scrolling.
            className="w-fit max-w-[calc(100%-1rem)] justify-items-center gap-0 p-1 [&_[data-slot=calendar]]:[--cell-size:min(--spacing(11),(100vw_-_1.5rem)/7,(100dvh_-_8rem)/7)] [&_.rdp-week]:mt-0.5"
          >
            <DialogTitle className="sr-only">{label}</DialogTitle>
            {calendar}
          </DialogContent>
        </Dialog>
      ) : (
        <Popover>
          <PopoverTrigger asChild>{trigger}</PopoverTrigger>
          <PopoverContent
            className="max-h-(--radix-popover-content-available-height) w-auto overflow-y-auto p-0"
            align="start"
          >
            {calendar}
          </PopoverContent>
        </Popover>
      )}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}
