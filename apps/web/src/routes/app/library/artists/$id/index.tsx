import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { useDeleteLibraryArtist } from '@/hooks/api/library-artists/useDeleteLibraryArtist';
import {
  DiscIcon,
  ListBulletsIcon,
  MusicNoteIcon,
  MusicNotesIcon,
  HeartIcon,
  PencilIcon,
  PlusIcon,
  ShareIcon,
  TrashIcon,
  UserIcon,
} from '@phosphor-icons/react';
import { AlbumType } from '@repo/contracts';
import { useLibraryArtistAlbums } from '@/hooks/api/library-artists/useLibraryArtistAlbums';
import { useLibraryArtist } from '@/hooks/api/library-artists/useLibraryArtist';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { DetailActions, DetailIconButton } from '@/components/library/DetailActions';
import { DetailHeader } from '@/components/library/DetailHeader';
import { MediaCard } from '@/components/library/MediaCard';
import { shareOrCopyAppLink } from '@/lib/share-app-link';
import { DetailPageSkeleton } from '@/components/app/LoadingSkeletons';
import { Skeleton } from '@/components/ui/skeleton';

export const Route = createFileRoute('/app/library/artists/$id/')({
  component: RouteComponent,
});

const noop = () => {};

function RouteComponent() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  const { data: artistResponse, isLoading: isArtistLoading } = useLibraryArtist(id);
  const artist = artistResponse?.data?.artist;

  const { mutateAsync: deleteArtist, isPending: isDeleting } = useDeleteLibraryArtist();
  const { data: albumsData, isLoading: isAlbumsLoading } = useLibraryArtistAlbums(
    id,
    1,
    10,
    AlbumType.album,
  );

  const { data: epsData, isLoading: isEpsLoading } = useLibraryArtistAlbums(
    id,
    1,
    10,
    AlbumType.ep,
  );

  const { data: singlesData, isLoading: isSinglesLoading } = useLibraryArtistAlbums(
    id,
    1,
    10,
    AlbumType.single,
  );

  const { data: compilationsData, isLoading: isCompilationsLoading } = useLibraryArtistAlbums(
    id,
    1,
    10,
    AlbumType.compilation,
  );

  const albums = albumsData?.data?.items?.map((item) => item.album) || [];
  const eps = epsData?.data?.items?.map((item) => item.album) || [];
  const singles = singlesData?.data?.items?.map((item) => item.album) || [];
  const compilations = compilationsData?.data?.items?.map((item) => item.album) || [];

  const handleDelete = async () => {
    try {
      await deleteArtist(id);
      setIsDeleteDialogOpen(false);
      navigate({ to: '/app/library/artists' });
    } catch (error) {
      console.error('Failed to delete artist:', error);
    }
  };

  if (isArtistLoading) {
    return <DetailPageSkeleton label="Loading artist details..." />;
  }

  if (!artist) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">Artist not found</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full min-h-full pb-8">
      <DetailHeader
        kind={artist.isCommunity ? 'Community Artist' : 'Private Artist'}
        title={artist.name}
        artworkShape="circle"
        artwork={
          artist.avatar?.url || artist.avatarId ? (
            <img
              src={artist.avatar?.url || `/api/images/${artist.avatarId}`}
              alt={artist.name}
              className="size-full object-cover"
            />
          ) : (
            <UserIcon className="size-1/2 text-muted-foreground" weight="duotone" />
          )
        }
        banner={
          <div className="h-40 sm:h-48 md:h-64 w-full bg-surface/40 rounded-xl shadow-sm border border-border/50 overflow-hidden relative group">
            {artist.banner?.url || artist.bannerId ? (
              <img
                src={artist.banner?.url || `/api/images/${artist.bannerId}`}
                alt="Banner"
                className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity duration-500"
              />
            ) : (
              <div className="size-full bg-linear-to-b from-background to-surface flex items-center justify-center">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(120,119,198,0.15),transparent_70%)]" />
              </div>
            )}
            <div className="absolute inset-0 bg-linear-to-t from-background/80 to-transparent" />
          </div>
        }
      />

      {/* Actions & Content */}
      <div className="px-2 mt-8 md:mt-12 flex flex-col gap-6 md:gap-8">
        {/* There is no API for an artist's tracks or favorites yet, so playback stays disabled. */}
        <DetailActions
          onPlay={noop}
          onShuffle={noop}
          playDisabled
          menu={
            <>
              <DropdownMenuItem
                className="gap-2"
                onClick={() =>
                  void shareOrCopyAppLink({
                    title: artist.name,
                    url: `${window.location.origin}/app/library/artists/${id}`,
                  })
                }
              >
                <ShareIcon size={18} /> Share
              </DropdownMenuItem>
              <DropdownMenuItem asChild className="gap-2">
                <Link to="/app/library/artists/$id/add-content" params={{ id }}>
                  <PlusIcon size={18} /> Add Content
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild className="gap-2">
                <Link to="/app/library/artists/$id/edit" params={{ id }}>
                  <PencilIcon size={18} /> Edit
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => setIsDeleteDialogOpen(true)}
                className="gap-2 text-destructive focus:text-destructive"
              >
                <TrashIcon size={18} /> Delete
              </DropdownMenuItem>
            </>
          }
        >
          <DetailIconButton aria-label="Add to favorites">
            <HeartIcon size={20} />
          </DetailIconButton>
        </DetailActions>

        <Separator className="opacity-50 my-1 md:my-0" />

        {/* Albums Section */}
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <h3 className="heading-section text-foreground">Albums</h3>
          </div>

          {isAlbumsLoading ? (
            <div className="grid grid-cols-2 gap-3 md:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="flex flex-col gap-3">
                  <Skeleton className="aspect-square w-full rounded-xl" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              ))}
            </div>
          ) : albums.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 md:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
              {albums.map((album) => {
                if (!album) return null;
                return (
                  <MediaCard
                    key={album.id}
                    id={album.id}
                    title={album.name}
                    subtitle={album.releaseDate?.getFullYear().toString() ?? 'Unknown'}
                    coverUrl={album.cover?.url ?? undefined}
                    link={`/app/library/albums/${album.id}`}
                    placeholderIcon={
                      <DiscIcon className="size-1/2 text-muted-foreground" weight="duotone" />
                    }
                  />
                );
              })}
            </div>
          ) : (
            <div className="py-8 md:py-12 flex flex-col items-center justify-center border border-dashed border-border/40 rounded-xl bg-surface/10">
              <p className="text-muted-foreground text-sm font-medium">No albums yet</p>
              <Button variant="link" asChild className="mt-2 h-auto p-0 text-primary">
                <Link to="/app/library/artists/$id/add-content" params={{ id }}>
                  Add your first album
                </Link>
              </Button>
            </div>
          )}
        </div>

        {/* EPs Section */}
        {(isEpsLoading || eps.length > 0) && (
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between">
              <h3 className="heading-section text-foreground">EPs</h3>
            </div>

            {isEpsLoading ? (
              <div className="grid grid-cols-2 gap-3 md:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="flex flex-col gap-3">
                    <Skeleton className="aspect-square w-full rounded-xl" />
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 md:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
                {eps.map((album) => {
                  if (!album) return null;
                  return (
                    <MediaCard
                      key={album.id}
                      id={album.id}
                      title={album.name}
                      subtitle={album.releaseDate?.getFullYear().toString() ?? 'Unknown'}
                      coverUrl={album.cover?.url ?? undefined}
                      link={`/app/library/albums/${album.id}`}
                      placeholderIcon={
                        <MusicNotesIcon
                          className="size-1/2 text-muted-foreground"
                          weight="duotone"
                        />
                      }
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Singles Section */}
        {(isSinglesLoading || singles.length > 0) && (
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between">
              <h3 className="heading-section text-foreground">Singles</h3>
            </div>

            {isSinglesLoading ? (
              <div className="grid grid-cols-2 gap-3 md:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="flex flex-col gap-3">
                    <Skeleton className="aspect-square w-full rounded-xl" />
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 md:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
                {singles.map((album) => {
                  if (!album) return null;
                  return (
                    <MediaCard
                      key={album.id}
                      id={album.id}
                      title={album.name}
                      subtitle={album.releaseDate?.getFullYear().toString() ?? 'Unknown'}
                      coverUrl={album.cover?.url ?? undefined}
                      link={`/app/library/albums/${album.id}`}
                      placeholderIcon={
                        <MusicNoteIcon
                          className="size-1/2 text-muted-foreground"
                          weight="duotone"
                        />
                      }
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Compilations Section */}
        {(isCompilationsLoading || compilations.length > 0) && (
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between">
              <h3 className="heading-section text-foreground">Compilations</h3>
            </div>

            {isCompilationsLoading ? (
              <div className="grid grid-cols-2 gap-3 md:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="flex flex-col gap-3">
                    <Skeleton className="aspect-square w-full rounded-xl" />
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 md:gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
                {compilations.map((album) => {
                  if (!album) return null;
                  return (
                    <MediaCard
                      key={album.id}
                      id={album.id}
                      title={album.name}
                      subtitle={album.releaseDate?.getFullYear().toString() ?? 'Unknown'}
                      coverUrl={album.cover?.url ?? undefined}
                      link={`/app/library/albums/${album.id}`}
                      placeholderIcon={
                        <ListBulletsIcon
                          className="size-1/2 text-muted-foreground"
                          weight="duotone"
                        />
                      }
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Artist</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{' '}
              <span className="font-semibold text-foreground">{artist.name}</span>? This action
              cannot be undone and will remove all associated local data.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsDeleteDialogOpen(false)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={isDeleting}>
              {isDeleting ? 'Deleting...' : 'Delete Artist'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
