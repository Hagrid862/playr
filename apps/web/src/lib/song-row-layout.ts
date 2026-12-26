/** Number, title and time. Narrower on phones, so the title keeps its width. */
export const SONG_ROW_COLUMNS_CLASS =
  'grid-cols-[1.75rem_minmax(0,1fr)_auto] gap-2 px-2 sm:grid-cols-[3rem_minmax(0,1fr)_auto] sm:gap-4 sm:px-4' as const;

/** Room at the end of a row for the actions button that touch screens get. */
export const SONG_ROW_ACTIONS_SPACE_CLASS = 'pointer-coarse:pr-12 sm:pointer-coarse:pr-14' as const;
