import { createFileRoute } from '@tanstack/react-router';
import { AddNewActions } from '@/components/app/AddNewActions';
import { usePersistentNavigation } from '@/hooks/usePersistentNavigation';

export const Route = createFileRoute('/app/new/')({
  component: RouteComponent,
});

function RouteComponent() {
  usePersistentNavigation('new', '/app/new');

  return <AddNewActions />;
}
