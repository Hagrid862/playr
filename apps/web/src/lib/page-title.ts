import type { FileRouteTypes } from '@/routeTree.gen';

const APP_NAME = 'Playr';
const NOT_FOUND_TITLE = 'Page not found';

// Keyed by route id, so a new route does not type check until it has a title.
const ROUTE_TITLES: Record<FileRouteTypes['id'], string> = {
  __root__: NOT_FOUND_TITLE,
  '/': 'Home',
  '/app': 'Home',
  '/app/': 'Home',
  '/app/new/': 'Add new',
  '/app/search/': 'Search',
  '/app/playlists': 'Playlists',
  '/app/playlists/': 'Playlists',
  '/app/playlists/create': 'New playlist',
  '/app/playlists/$playlistId/': 'Playlist',
  '/app/playlists/$playlistId/edit': 'Edit playlist',
  '/app/library/overview': 'Overview',
  '/app/library/overview/': 'Overview',
  '/app/library/songs': 'Songs',
  '/app/library/songs/': 'Songs',
  '/app/library/albums': 'Albums',
  '/app/library/albums/': 'Albums',
  '/app/library/albums/create': 'New album',
  '/app/library/albums/$id/': 'Album',
  '/app/library/albums/$id/edit': 'Edit album',
  '/app/library/albums/$id/add-content/': 'Add songs',
  '/app/library/albums/$id/songs/$songId/edit': 'Edit song',
  '/app/library/artists': 'Artists',
  '/app/library/artists/': 'Artists',
  '/app/library/artists/create': 'New artist',
  '/app/library/artists/$id/': 'Artist',
  '/app/library/artists/$id/edit': 'Edit artist',
  '/app/library/artists/$id/add-content/': 'New album',
  '/app/library/genres': 'Genres',
  '/app/library/genres/': 'Genres',
  '/app/library/genres/$genreId': 'Genre',
  '/auth/login': 'Sign in',
  '/auth/register': 'Create account',
  '/auth/forgot-password': 'Reset password',
  '/auth/verify-email': 'Verify email',
};

/** Browser-tab title of the deepest matched route; `undefined` when nothing matched the address. */
export function pageTitle(routeId: string | undefined): string {
  return documentTitle(ROUTE_TITLES[routeId as FileRouteTypes['id']] ?? NOT_FOUND_TITLE);
}

export function documentTitle(title: string): string {
  return `${title} · ${APP_NAME}`;
}
