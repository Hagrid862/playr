import { AlbumsListPage } from '@/components/library/albums/AlbumsListPage';
import { validateAlbumsSearch } from '@/lib/library/listSearch';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/app/library/albums/')({
  component: RouteComponent,
  validateSearch: validateAlbumsSearch,
});

function RouteComponent() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <AlbumsListPage
      search={search}
      onSearchChange={(next) => void navigate({ search: next, replace: true, resetScroll: false })}
    />
  );
}
