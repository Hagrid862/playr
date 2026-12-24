import { Button } from '@/components/ui/button';

interface SearchPaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export function SearchPagination({ page, totalPages, onPageChange }: SearchPaginationProps) {
  // A link can point past the last page; keep a way back from there.
  if (totalPages === 0 || (totalPages === 1 && page === 1)) return null;

  return (
    <nav aria-label="Search results pages" className="flex items-center justify-center gap-3 py-2">
      <Button
        variant="outline"
        size="sm"
        className="pointer-coarse:h-11"
        disabled={page <= 1}
        onClick={() => onPageChange(Math.min(page - 1, totalPages))}
      >
        Previous
      </Button>
      <span className="text-sm text-muted-foreground tabular-nums">
        Page {page} of {totalPages}
      </span>
      <Button
        variant="outline"
        size="sm"
        className="pointer-coarse:h-11"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        Next
      </Button>
    </nav>
  );
}
