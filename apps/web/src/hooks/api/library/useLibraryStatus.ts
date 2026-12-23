import { useState } from 'react';
import { useLibrary } from './useLibrary';

/**
 * The library query with its last settled error. Refetching a query that has no data (window
 * focus, reconnect, another screen mounting) clears the error and makes it pending again; keeping
 * the error keeps the same screen, focus and messages meanwhile.
 */
export function useLibraryStatus(enabled = true) {
  const library = useLibrary(enabled);
  const [settledError, setSettledError] = useState<Error | null>(null);
  if (!library.isPending && library.error !== settledError) setSettledError(library.error);
  const error = library.isPending ? settledError : library.error;

  return { library, error };
}
