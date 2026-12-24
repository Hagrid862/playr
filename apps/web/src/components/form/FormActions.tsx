import { Separator } from '@/components/ui/separator';
import type { ReactNode } from 'react';

/**
 * Footer of a create or edit form. Pass the cancel button first and the submit button second.
 * Phones get full-width buttons with submit on top; wider screens put cancel left and submit right.
 */
export function FormActions({ children }: { children: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col gap-6">
      <Separator />
      <div className="flex flex-col-reverse gap-3 *:w-full *:pointer-coarse:h-11 sm:flex-row sm:items-center sm:justify-between sm:*:w-auto sm:*:min-w-32">
        {children}
      </div>
    </div>
  );
}
