import { ArtistsListPage } from '@/components/library/artists/ArtistsListPage';
import { validateArtistsSearch } from '@/lib/library/listSearch';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/app/library/artists/')({
  component: RouteComponent,
  validateSearch: validateArtistsSearch,
  staticData: {
    title: 'Artists',
    description: 'Library',
  },
});

function RouteComponent() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <ArtistsListPage
      search={search}
      onSearchChange={(next) => void navigate({ search: next, replace: true, resetScroll: false })}
    />
  );
}
