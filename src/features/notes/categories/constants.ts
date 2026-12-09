import type { CategoryColor } from '@/domain/notes';
import { CATEGORY_COLORS } from '@/theme/category-colors';

import { CATEGORY_ICONS } from '../constants';

/** The longest category name the editor accepts. */
export const CATEGORY_NAME_MAX = 30;
/** What a new category starts with. */
export const DEFAULT_NEW_COLOR: CategoryColor = 'blue';
export const DEFAULT_NEW_ICON = 'tag';

/** The swatches, in the palette's order. */
export const COLOR_TOKENS = Object.keys(CATEGORY_COLORS) as CategoryColor[];
/** The icon grid, in the icon table's order. */
export const ICON_KEYS = Object.keys(CATEGORY_ICONS);

/** Sizes in points at the default text size. */
export const SWATCH_SIZE = 44;
export const ICON_CELL_SIZE = 48;
export const ICON_GLYPH_SIZE = 24;
export const LIST_ICON_SIZE = 22;
/** A category name stops growing here: at the biggest text sizes a long Greek word would not fit beside the icon and the drag handle, and broke mid-word. */
export const NAME_MAX_FONT_SCALE = 1.5;
export const SWATCH_CHECK_SIZE = 20;
/** The border of the chosen icon cell. */
export const SELECTED_BORDER_WIDTH = 2;
/** Room under the list so the + button never sits at the screen edge. */
export const LIST_BOTTOM_GAP = 24;
