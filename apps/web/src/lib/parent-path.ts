const LIBRARY_HOME = '/app/library/overview';

const PARENT_PATHS: [RegExp, (match: RegExpMatchArray) => string][] = [
  [
    /^\/app\/library\/(albums|artists)\/([^/]+)\/(?:edit|add-content)$/,
    ([, section, id]) => `/app/library/${section}/${id}`,
  ],
  [
    /^\/app\/library\/albums\/([^/]+)\/songs\/[^/]+\/edit$/,
    ([, id]) => `/app/library/albums/${id}`,
  ],
  [/^\/app\/library\/(albums|artists|genres)\/[^/]+$/, ([, section]) => `/app/library/${section}`],
  [/^\/app\/library\/(?:albums|artists|genres|songs)$/, () => LIBRARY_HOME],
  [/^\/app\/playlists\/([^/]+)\/edit$/, ([, id]) => `/app/playlists/${id}`],
  [/^\/app\/playlists\/[^/]+$/, () => '/app/playlists'],
];

/** The page one level up from `pathname`; the app home when there is none. */
export function getParentPath(pathname: string): string {
  const path = pathname.replace(/\/+$/, '');
  for (const [pattern, toParent] of PARENT_PATHS) {
    const match = path.match(pattern);
    if (match) return toParent(match);
  }
  return '/app';
}
