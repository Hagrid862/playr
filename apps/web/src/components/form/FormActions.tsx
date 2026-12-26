import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

/**
 * Footer of a create or edit form. Pass the cancel button first and the submit button second.
 * Phones get full-width buttons with submit on top; wider screens put cancel left and submit right.
 * `singleRow` keeps them side by side on phones too, for a bar that stays over the form.
 */
export function FormActions({
  children,
  singleRow = false,
}: {
  children: ReactNode;
  singleRow?: boolean;
}) {
  return (
    <div className={cn('flex shrink-0 flex-col', singleRow ? 'gap-3 sm:gap-6' : 'gap-6')}>
      <Separator />
      <div
        className={cn(
          'flex gap-3 *:pointer-coarse:h-11 sm:flex-row sm:items-center sm:justify-between sm:*:w-auto sm:*:min-w-32',
          singleRow ? 'flex-row *:flex-1 sm:*:flex-none' : 'flex-col-reverse *:w-full',
        )}
      >
        {children}
      </div>
    </div>
  );
}
