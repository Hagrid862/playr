import { LibraryOverviewStats } from '@/components/library/LibraryOverviewStats';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Skeleton } from '@/components/ui/skeleton';
import { useCreateLibrary, useLibrary } from '@/hooks/api/library';
import { ApiError } from '@/lib/api-error';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/app/library/overview/')({
  component: RouteComponent,
});

function RouteComponent() {
  const { data: libraryResponse, isLoading, error } = useLibrary();
  const { mutate: createLibrary, isPending } = useCreateLibrary();

  const handleCreateLibrary = () => {
    createLibrary({});
  };

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="flex flex-col items-center justify-center p-8 gap-4">
          <Spinner className="size-8 text-primary" />
          <Skeleton className="h-6 w-48" />
        </div>
      );
    }

    if (error) {
      if (error instanceof ApiError && error.status === 404) {
        return (
          <div className="flex flex-col items-center justify-center text-center gap-6 py-16">
            <div className="space-y-2">
              <h2 className="heading-page">You don&apos;t have a library yet.</h2>
              <p className="text-muted-foreground text-lg">
                Create one for free and start organizing your music.
              </p>
            </div>

            <Button
              size="lg"
              onClick={handleCreateLibrary}
              disabled={isPending}
              className="min-h-11 min-w-40 relative overflow-hidden"
            >
              {isPending ? (
                <div className="flex items-center gap-2">
                  <Spinner className="size-4" />
                  <span>Just a sec...</span>
                </div>
              ) : (
                'Create Library'
              )}
            </Button>
          </div>
        );
      }

      return (
        <div className="p-8 text-center text-destructive">
          <h2 className="heading-section mb-2">Error</h2>
          <p>{error.message}</p>
        </div>
      );
    }

    if (libraryResponse?.data) {
      return (
        <div className="flex w-full max-w-3xl flex-col gap-6 self-start">
          <h2 className="heading-page text-primary">Your Library</h2>
          <LibraryOverviewStats />
        </div>
      );
    }

    return null;
  };

  return <div className="flex flex-col items-center">{renderContent()}</div>;
}
