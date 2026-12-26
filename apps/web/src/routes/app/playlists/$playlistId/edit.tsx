import { PlaylistLoadError } from '@/components/playlists/PlaylistLoadError';
import { PlaylistEditHero } from '@/components/playlists/PlaylistEditHero';
import { PlaylistEditTrackList } from '@/components/playlists/PlaylistEditTrackList';
import { usePlaylistEditDraft } from '@/components/playlists/playlist-edit-draft.context';
import { Separator } from '@/components/ui/separator';
import { PlaylistSystemRole } from '@repo/contracts';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { DetailPageSkeleton } from '@/components/app/LoadingSkeletons';

export const Route = createFileRoute('/app/playlists/$playlistId/edit')({
  component: RouteComponent,
});

function RouteComponent() {
  const { playlistId } = Route.useParams();
  const navigate = useNavigate();
  const { detail, isLoading, initialSnapshot, loadError, retryLoad } = usePlaylistEditDraft();

  useEffect(() => {
    if (!detail) return;
    if (detail.systemRole === PlaylistSystemRole.favorites) {
      toast.error('You cannot edit the favorites playlist');
      void navigate({ to: '/app/playlists/$playlistId', params: { playlistId } });
    }
  }, [detail, navigate, playlistId]);

  if (loadError) {
    return <PlaylistLoadError error={loadError} onRetry={retryLoad} />;
  }

  if (isLoading || !detail) {
    return <DetailPageSkeleton label="Loading playlist…" />;
  }

  if (detail.systemRole === PlaylistSystemRole.favorites) {
    return null;
  }

  if (!initialSnapshot) {
    return <DetailPageSkeleton label="Loading playlist…" />;
  }

  return (
    <div className="flex flex-col w-full min-h-full pb-8">
      <PlaylistEditHero />
      <Separator className="mt-10 mx-6 data-[orientation=horizontal]:w-auto opacity-50" />
      <div className="mt-12">
        <PlaylistEditTrackList />
      </div>
    </div>
  );
}
