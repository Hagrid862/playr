import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useCreateLibrary } from '@/hooks/api/library/useCreateLibrary';
import { BooksIcon } from '@phosphor-icons/react';
import { HomeStatePanel } from './HomeStatePanel';

/** First step for an account that has no library yet. */
export function HomeCreateLibrary() {
  const { mutate: createLibrary, isPending, isError } = useCreateLibrary();

  return (
    <HomeStatePanel
      icon={<BooksIcon className="size-10 text-muted-foreground" weight="duotone" />}
      title="Create your library"
      description="Your library holds your music and playlists. Create it to start importing."
    >
      <Button size="lg" onClick={() => createLibrary({})} disabled={isPending}>
        {isPending ? (
          <>
            <Spinner className="size-4" />
            Creating library…
          </>
        ) : (
          'Create Library'
        )}
      </Button>
      {isError && (
        <p role="alert" className="text-sm text-destructive">
          Couldn&apos;t create your library. Try again.
        </p>
      )}
    </HomeStatePanel>
  );
}
