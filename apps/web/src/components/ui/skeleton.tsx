import { cn } from '@/lib/utils';

function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        'bg-foreground/8 dark:bg-muted rounded-md motion-safe:animate-pulse',
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
