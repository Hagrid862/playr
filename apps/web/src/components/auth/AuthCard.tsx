import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

interface AuthPageProps {
  children: ReactNode;
  /** Show a back link to the app in the top-left corner. */
  showBackLink?: boolean;
  /** Content rendered under the card, e.g. a link to the other auth page. */
  below?: ReactNode;
}

/** Full-screen shell shared by all account pages (sign in, sign up, password reset...). */
export function AuthPage({ children, showBackLink = false, below }: AuthPageProps) {
  return (
    <div className="relative flex min-h-dvh w-full flex-col items-center justify-center bg-background px-4 py-16">
      {showBackLink && (
        <div className="absolute top-4 left-4 md:top-8 md:left-8">
          <Button variant="ghost" size="icon" asChild className="h-10 w-10">
            <Link to="/app" aria-label="Back to Playr">
              <ArrowLeftIcon size={24} aria-hidden />
            </Link>
          </Button>
        </div>
      )}
      <div className="flex w-full flex-col items-center">
        {children}
        {below && (
          <div className="mt-4 flex w-full justify-center *:h-auto *:max-w-full *:text-center *:whitespace-normal">
            {below}
          </div>
        )}
      </div>
    </div>
  );
}

interface AuthCardProps {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Optional side panel; turns the card into a wide two-column layout on large screens. */
  aside?: ReactNode;
  className?: string;
}

/** Card used by every account form, so all of them share width, spacing and typography. */
export function AuthCard({
  title,
  description,
  children,
  footer,
  aside,
  className,
}: AuthCardProps) {
  const header = (
    <CardHeader className={aside ? 'p-0 pb-4' : undefined}>
      <CardTitle className="text-2xl">{title}</CardTitle>
      {description && <CardDescription className="py-2">{description}</CardDescription>}
    </CardHeader>
  );

  return (
    <Card
      className={cn(
        'w-full max-w-sm',
        aside && 'max-w-md gap-0 overflow-hidden pt-0 pb-0 lg:max-w-4xl',
        className,
      )}
    >
      {aside ? (
        <CardContent className="p-0">
          <div className="flex flex-col lg:flex-row">
            {aside}
            <Separator orientation="vertical" />
            <div className="p-6 lg:w-1/2">
              {header}
              <div className="grid gap-6">{children}</div>
            </div>
          </div>
        </CardContent>
      ) : (
        <>
          {header}
          <CardContent className="grid gap-6">{children}</CardContent>
        </>
      )}
      {footer && (
        <CardFooter className="flex flex-col gap-2 border-t border-border/40 bg-muted/30">
          {footer}
        </CardFooter>
      )}
    </Card>
  );
}
