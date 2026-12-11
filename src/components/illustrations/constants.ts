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
/**
 * Home at large text on a short screen: Add a reminder has to stay above the tab bar under a long body, so the
 * drawing is smaller than the other screens' tight size (with Home's spacing tightened too).
 */
export const ILLUSTRATION_SIZE_HOME_TIGHT = 76;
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

/** The brand bell (assets/brand) placed in the 160 box: centred, about 90 units wide. */
export const BELL_PLACE = 'translate(80 86) scale(0.205) translate(-405 -389)';
/** The gap the dome cuts into the ears, and the badge into the dome, in bell units (as the logo's masks). */
export const BELL_GAP_STROKE = 52;
export const BELL_BADGE_GAP_R = 105;
export const BELL_CHECK_STROKE = 22;
/** The gradient across the bell, in bell units (top-left of the dome to its bottom-right). */
export const BELL_GRADIENT = { x1: 241, y1: 160, x2: 590, y2: 566 } as const;

/** The calendar page's day cells (No history): columns and rows, in the 160 box. */
export const CALENDAR_CELL_XS = [44, 58, 72, 86] as const;
export const CALENDAR_CELL_YS = [70, 83, 96] as const;
