/** `1 album`, `2 albums`, `0 albums`. */
export function pluralize(count: number, noun: string, pluralNoun = `${noun}s`) {
  return `${count} ${count === 1 ? noun : pluralNoun}`;
}

/** `3 songs`, or `50 of 120 songs` while the rest of the list is not loaded. */
export function formatLoadedOfTotal(loaded: number, total: number | undefined, noun: string) {
  if (total == null) return pluralize(loaded, noun);
  if (loaded >= total) return pluralize(total, noun);
  return `${loaded} of ${pluralize(total, noun)}`;
}

/** The one label for the kind of an artist, wherever it is shown. */
export function artistKindLabel(artist: { isCommunity?: boolean } | null | undefined) {
  return artist?.isCommunity ? 'Community Artist' : 'Private Artist';
}
