/** Phones: no sidebar, bottom navigation and a compact player bar. */
export const PHONE_QUERY = '(max-width: 640px)';
/** From here up: expandable sidebar and the full desktop player. */
export const LARGE_SCREEN_QUERY = '(min-width: 1200px)';
/** From here up the queue is a column beside the page; below, a sheet that covers it. */
export const QUEUE_COLUMN_QUERY = '(min-width: 1500px)';
/** From here up the header has a search field; below, search is an overlay (Tailwind `md`). */
export const HEADER_SEARCH_QUERY = '(min-width: 768px)';
/** Phones held sideways: too short for the whole sidebar, narrow enough for the library tabs. */
export const SHORT_RAIL_QUERY =
  '(max-height: 500px) and (orientation: landscape) and (max-width: 1023px)';
