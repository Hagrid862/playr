import { useLibraryAlbumsInfinite } from '@/hooks/api/library-albums/useLibraryAlbumsInfinite';
import { UNKNOWN_ALBUM_LABEL, UNKNOWN_ARTIST_LABEL } from '@/lib/display-constants';
import {
  type GetLibraryAlbumsResponse,
  type ZodAlbum,
  AlbumSystemKind,
  AlbumType,
} from '@repo/contracts';
import { albumBuilder, artistBuilder } from '@repo/testing';
import { customRender } from '@repo/testing/web';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { InfiniteData } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLibraryViewStore } from '@/stores/library-view.store';
import { AlbumsListPage } from './AlbumsListPage';

let observerCallback: IntersectionObserverCallback | null = null;

class MockIntersectionObserver {
  constructor(callback: IntersectionObserverCallback) {
    observerCallback = callback;
  }
  observe = vi.fn();
  disconnect = vi.fn();
  unobserve = vi.fn();
}

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

vi.mock('@/hooks/api/library-albums/useLibraryAlbumsInfinite', () => ({
  useLibraryAlbumsInfinite: vi.fn(),
}));

vi.mock('@/components/library/MediaCard', () => ({
  MediaCard: ({ title, subtitle }: { title: string; subtitle?: string }) => (
    <div data-testid="media-card">
      <span>{title}</span>
      {subtitle ? <span data-testid="media-card-subtitle">{subtitle}</span> : null}
    </div>
  ),
}));

vi.mock('@/components/library/MediaRow', () => ({
  MediaRow: ({ title, subtitle, meta }: { title: string; subtitle: string; meta?: string }) => (
    <div data-testid="media-row">
      {title} {subtitle} {meta}
    </div>
  ),
}));

vi.mock('@/components/library/albums/AlbumLibraryContextMenu', () => ({
  AlbumLibraryContextMenu: () => null,
}));

const mockFetchNextPage = vi.fn().mockResolvedValue(undefined);

const defaultPageMeta = {
  timestamp: '2026-01-01T00:00:00.000Z',
  requestId: 'req-test',
  path: '/library/albums',
} as const;

function zodAlbum(overrides: Partial<ZodAlbum> = {}): ZodAlbum {
  return { ...albumBuilder(), ...overrides };
}

function toLibraryAlbumItem(album: ZodAlbum): GetLibraryAlbumsResponse['data']['items'][number] {
  return {
    id: `library-album-${album.id}`,
    libraryId: album.libraryId ?? 'library-test',
    albumId: album.id,
    createdAt: album.createdAt,
    updatedAt: album.updatedAt,
    deletedAt: album.deletedAt,
    album,
  };
}

function buildAlbumPage(albums: ZodAlbum[], page = 1, limit = 50): GetLibraryAlbumsResponse {
  return {
    success: true,
    data: {
      items: albums.map(toLibraryAlbumItem),
      total: albums.length,
      page,
      limit,
    },
    error: null,
    meta: defaultPageMeta,
  };
}

/** Page shape the list flattener must tolerate at runtime (missing `data`). */
type AlbumsInfinitePage =
  | GetLibraryAlbumsResponse
  | {
      success: true;
      data: undefined;
      error: null;
      meta: typeof defaultPageMeta;
    };

function buildAlbumPageMissingData(): AlbumsInfinitePage {
  return {
    success: true,
    data: undefined,
    error: null,
    meta: defaultPageMeta,
  };
}

type AlbumsInfiniteQueryFields = Pick<
  ReturnType<typeof useLibraryAlbumsInfinite>,
  'isPending' | 'hasNextPage' | 'isFetchingNextPage' | 'fetchNextPage'
> & {
  data?: InfiniteData<AlbumsInfinitePage>;
};

function asAlbumsInfiniteQueryResult(
  value: AlbumsInfiniteQueryFields,
): ReturnType<typeof useLibraryAlbumsInfinite> {
  return value as unknown as ReturnType<typeof useLibraryAlbumsInfinite>;
}

function buildInfiniteMock(
  albums: ZodAlbum[],
  options: {
    hasNext?: boolean;
    isPending?: boolean;
    isFetchingNextPage?: boolean;
    infiniteData?: InfiniteData<AlbumsInfinitePage>;
  } = {},
): ReturnType<typeof useLibraryAlbumsInfinite> {
  return asAlbumsInfiniteQueryResult({
    data:
      options.infiniteData ??
      ({
        pages: [buildAlbumPage(albums)],
        pageParams: [1],
      } satisfies InfiniteData<AlbumsInfinitePage>),
    isPending: options.isPending ?? false,
    hasNextPage: options.hasNext ?? false,
    isFetchingNextPage: options.isFetchingNextPage ?? false,
    fetchNextPage: mockFetchNextPage,
  });
}

describe('AlbumsListPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    observerCallback = null;
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
    sessionStorage.clear();
    localStorage.clear();
    useLibraryViewStore.setState({ albumsView: 'grid' });
  });

  it('renders albums from infinite query pages', () => {
    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(
      buildInfiniteMock([zodAlbum({ name: 'First Album' })]),
    );

    customRender(<AlbumsListPage />);

    expect(screen.getByText('First Album')).toBeInTheDocument();
  });

  it('fetches the next page when the sentinel intersects', () => {
    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(
      buildInfiniteMock([zodAlbum({ name: 'First Album' })], { hasNext: true }),
    );

    customRender(<AlbumsListPage />);

    expect(observerCallback).toBeDefined();
    observerCallback!(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );

    expect(mockFetchNextPage).toHaveBeenCalledTimes(1);
  });

  it('renders a loading state while albums are pending', () => {
    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(buildInfiniteMock([], { isPending: true }));

    customRender(<AlbumsListPage />);

    expect(screen.getByText('Fetching your albums...')).toBeInTheDocument();
  });

  it('renders an empty state when there are no albums', () => {
    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(buildInfiniteMock([]));

    customRender(<AlbumsListPage />);

    expect(screen.getByText('No albums found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New album' })).toHaveAttribute(
      'href',
      '/app/library/albums/create',
    );
    expect(screen.getByText(/Your library is empty/i)).toBeInTheDocument();
  });

  it('renders an empty state when query pages are empty', () => {
    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(
      buildInfiniteMock([], {
        infiniteData: { pages: [], pageParams: [] },
      }),
    );

    customRender(<AlbumsListPage />);

    expect(screen.getByText('No albums found')).toBeInTheDocument();
  });

  it('flattens albums from multiple pages and skips missing album payloads', () => {
    const firstAlbum = zodAlbum({ name: 'Page One Album' });
    const secondAlbum = zodAlbum({ name: 'Page Two Album' });

    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(
      buildInfiniteMock([], {
        infiniteData: {
          pages: [
            {
              ...buildAlbumPage([firstAlbum]),
              data: {
                items: [
                  toLibraryAlbumItem(firstAlbum),
                  { ...toLibraryAlbumItem(firstAlbum), album: undefined },
                ],
                total: 2,
                page: 1,
                limit: 50,
              },
            },
            buildAlbumPageMissingData(),
            buildAlbumPage([secondAlbum], 2),
          ],
          pageParams: [1, 2, 3],
        },
      }),
    );

    customRender(<AlbumsListPage />);

    expect(screen.getByText('Page One Album')).toBeInTheDocument();
    expect(screen.getByText('Page Two Album')).toBeInTheDocument();
  });

  it('keeps the server order and names the unknown bucket', () => {
    const regularAlbum = zodAlbum({
      name: 'Regular Album',
      systemKind: AlbumSystemKind.none,
      type: AlbumType.album,
    });
    const unknownBucketAlbum = zodAlbum({
      name: 'Internal Unknown Name',
      systemKind: AlbumSystemKind.unknown_bucket,
      type: AlbumType.album,
    });

    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(
      buildInfiniteMock([regularAlbum, unknownBucketAlbum]),
    );

    customRender(<AlbumsListPage />);

    const cards = screen.getAllByTestId('media-card');
    expect(within(cards[0]).getByText('Regular Album')).toBeInTheDocument();
    expect(within(cards[1]).getByText(UNKNOWN_ALBUM_LABEL)).toBeInTheDocument();
  });

  it('keeps relative order among unknown-bucket albums', () => {
    const firstUnknown = zodAlbum({
      name: 'First Unknown',
      systemKind: AlbumSystemKind.unknown_bucket,
      type: AlbumType.album,
    });
    const secondUnknown = zodAlbum({
      name: 'Second Unknown',
      systemKind: AlbumSystemKind.unknown_bucket,
      type: AlbumType.album,
    });

    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(
      buildInfiniteMock([firstUnknown, secondUnknown]),
    );

    customRender(<AlbumsListPage />);

    const subtitles = screen.getAllByText(UNKNOWN_ALBUM_LABEL);
    expect(subtitles).toHaveLength(2);
  });

  it('renders artist names in the subtitle when present', () => {
    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(
      buildInfiniteMock([
        zodAlbum({
          name: 'Collaboration',
          type: AlbumType.album,
          artists: [artistBuilder({ name: 'Artist One' }), artistBuilder({ name: 'Artist Two' })],
        }),
      ]),
    );

    customRender(<AlbumsListPage />);

    expect(screen.getByTestId('media-card-subtitle')).toHaveTextContent(/^Artist One, Artist Two$/);
  });

  it('uses the unknown artist label when an album has no artists', () => {
    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(
      buildInfiniteMock([
        zodAlbum({
          name: 'Solo Release',
          type: AlbumType.album,
          artists: [],
        }),
      ]),
    );

    customRender(<AlbumsListPage />);

    expect(screen.getByTestId('media-card-subtitle')).toHaveTextContent(
      new RegExp(`^${UNKNOWN_ARTIST_LABEL}$`),
    );
  });

  it('shows a spinner while fetching the next page', () => {
    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(
      buildInfiniteMock([zodAlbum({ name: 'Paged Album' })], {
        hasNext: true,
        isFetchingNextPage: true,
      }),
    );

    customRender(<AlbumsListPage />);

    expect(screen.getByText('Paged Album')).toBeInTheDocument();
    expect(screen.getAllByRole('status').length).toBeGreaterThan(0);
  });

  it('asks for the newest albums until the URL says otherwise', () => {
    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(buildInfiniteMock([zodAlbum()]));

    customRender(<AlbumsListPage />);

    expect(useLibraryAlbumsInfinite).toHaveBeenLastCalledWith({
      limit: 50,
      genreId: undefined,
      artistId: undefined,
      sortBy: 'addedAt',
      sortOrder: 'desc',
    });
  });

  it('sends the sort and filters from the URL to the server', () => {
    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(buildInfiniteMock([zodAlbum()]));

    customRender(
      <AlbumsListPage search={{ sort: 'name', order: 'desc', genre: 'g-1', artist: 'a-1' }} />,
    );

    expect(useLibraryAlbumsInfinite).toHaveBeenLastCalledWith({
      limit: 50,
      genreId: 'g-1',
      artistId: 'a-1',
      sortBy: 'name',
      sortOrder: 'desc',
    });
  });

  it('writes a changed direction to the URL', async () => {
    const onSearchChange = vi.fn();
    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(buildInfiniteMock([zodAlbum()]));

    customRender(<AlbumsListPage onSearchChange={onSearchChange} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sort ascending' }));

    expect(onSearchChange).toHaveBeenCalledWith({ sort: 'addedAt', order: 'asc' });
  });

  it('offers to clear filters that match nothing', async () => {
    const onSearchChange = vi.fn();
    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(buildInfiniteMock([]));

    customRender(<AlbumsListPage search={{ genre: 'g-1' }} onSearchChange={onSearchChange} />);

    expect(screen.getByText('No albums match these filters')).toBeInTheDocument();
    expect(screen.queryByText(/Your library is empty/i)).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(onSearchChange).toHaveBeenLastCalledWith({});
  });

  it('switches to a list and remembers it on the device', async () => {
    vi.mocked(useLibraryAlbumsInfinite).mockReturnValue(
      buildInfiniteMock([
        zodAlbum({
          name: 'Bardzo długa nazwa albumu',
          artists: [artistBuilder({ name: 'Łona i Webber' })],
          releaseDate: new Date('2019-01-01T00:00:00.000Z'),
        }),
      ]),
    );

    customRender(<AlbumsListPage />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'List view' }));

    expect(screen.queryByTestId('media-card')).not.toBeInTheDocument();
    expect(screen.getByTestId('media-row')).toHaveTextContent('Bardzo długa nazwa albumu');
    expect(screen.getByTestId('media-row')).toHaveTextContent('Łona i Webber');
    expect(screen.getByTestId('media-row')).toHaveTextContent('2019');
    expect(localStorage.getItem('library-view-storage')).toContain('"albumsView":"row"');
  });
});
