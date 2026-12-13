/** Every illustration is drawn in this box; the Svg scales it to the size it is given. */
export const ILLUSTRATION_VIEWBOX = '0 0 160 160';

/**
 * Illustration width as a share of the window, and its cap, in points: big at default text (about 250 pt on a
 * 6.3-inch phone, 230 on an iPhone SE).
 */
export const ILLUSTRATION_SHARE = 0.62;
export const ILLUSTRATION_MAX = 260;
/** At large text (iOS accessibility sizes / Android 1.5× and up) the text needs the room: a smaller drawing. */
export const ILLUSTRATION_SHARE_LARGE_TEXT = 0.45;
export const ILLUSTRATION_MAX_LARGE_TEXT = 190;
/** Large text on a short screen (iPhone SE class): smaller still, so the title stays on the first screen. */
export const ILLUSTRATION_SIZE_TIGHT = 120;
/** A window shorter than this, in points, counts as a short screen (iPhone SE: 667). */
export const SHORT_SCREEN_HEIGHT = 700;

/** The soft ground shadow under the shapes. */
export const GROUND = { cx: 80, cy: 134, rx: 34, ry: 4 } as const;

/** Gradient ids: one per illustration (ids are scoped to their own Svg, unique anyway for clarity). */
export const GRADIENT_ID = {
  allClear: 'illAllClearHero',
  noResults: 'illNoResultsHero',
  noNotes: 'illNoNotesHero',
  noArchived: 'illNoArchivedHero',
  noHistory: 'illNoHistoryHero',
  noCategories: 'illNoCategoriesHero',
} as const;

/** The hero gradient as a fill / stroke reference, per illustration. */
export const GRADIENT_FILL = {
  allClear: `url(#${GRADIENT_ID.allClear})`,
  noResults: `url(#${GRADIENT_ID.noResults})`,
  noNotes: `url(#${GRADIENT_ID.noNotes})`,
  noArchived: `url(#${GRADIENT_ID.noArchived})`,
  noHistory: `url(#${GRADIENT_ID.noHistory})`,
  noCategories: `url(#${GRADIENT_ID.noCategories})`,
} as const;

/** All clear: the brand cat peeking over its note, eyes closed and content, every row ticked (in the 160 box). */
export const CAT_EARS = ['M53,68 L56,38 L73,51 Z', 'M107,68 L104,38 L87,51 Z'] as const;
export const CAT_EAR_ROUND = 5;
export const CAT_HEAD = { cx: 80, cy: 72, rx: 33, ry: 26 } as const;
/** Closed, content eyes (the left one periwinkle, the right one amber). */
export const CAT_EYES = ['M61,70 Q67,76 73,70', 'M87,70 Q93,76 99,70'] as const;
export const CAT_EYE_STROKE = 3.5;
export const CAT_NOSE = 'M77,79 L83,79 L80,82.5 Z';
export const CAT_PAWS = [
  { cx: 65, cy: 87 },
  { cx: 95, cy: 87 },
] as const;
export const CAT_PAW = { rx: 9, ry: 5.5 } as const;
export const CAT_CARD = { x: 34, y: 86, width: 92, height: 44, r: 10 } as const;
export const CAT_ROWS = [
  { y: 96, lineWidth: 46 },
  { y: 112, lineWidth: 32 },
] as const;
export const CAT_BOX = { x: 45, size: 10, r: 3 } as const;
export const CAT_LINE = { x: 62, height: 4, r: 2 } as const;
/** The tick inside a box, relative to the box's top-left corner. */
export const CAT_TICK = 'M2.5,5.2 L4.4,7.1 L7.6,3.2';
export const CAT_TICK_STROKE = 1.8;
/** The gradient across the note, in the 160 box. */
export const CAT_CARD_GRADIENT = { x1: 34, y1: 86, x2: 126, y2: 130 } as const;

/** The calendar page's day cells (No history): columns and rows, in the 160 box. */
export const CALENDAR_CELL_XS = [44, 58, 72, 86] as const;
export const CALENDAR_CELL_YS = [70, 83, 96] as const;
