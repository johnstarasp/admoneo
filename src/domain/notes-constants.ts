import type { CategoryColor, DefaultCategoryKey } from './notes';

export type DefaultCategory = {
  readonly key: DefaultCategoryKey;
  readonly id: string;
  readonly color: CategoryColor;
  readonly icon: string;
};

/** The built-in note categories, in display order. Names come from `categories.defaults.<key>`. */
export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  { key: 'general', id: 'default-general', color: 'grey', icon: 'note' },
  { key: 'groceries', id: 'default-groceries', color: 'green', icon: 'cart' },
  { key: 'personal', id: 'default-personal', color: 'blue', icon: 'person' },
  { key: 'work', id: 'default-work', color: 'orange', icon: 'briefcase' },
  { key: 'ideas', id: 'default-ideas', color: 'yellow', icon: 'lightbulb' },
];

/** Two neighbouring positions closer than this need the whole list renumbered. */
export const MIN_POSITION_GAP = 1e-6;

/** The most items a checklist holds. */
export const MAX_ITEMS = 500;

/** The longest text of one checklist item. */
export const MAX_ITEM_TEXT = 500;

/** The longest reminder title and note a note may be turned into. */
export const PREFILL_MAX_TITLE = 200;
export const PREFILL_MAX_NOTE = 1000;

/** Every category colour token, for checking a synced category. */
export const CATEGORY_COLOR_KEYS: readonly CategoryColor[] = [
  'grey',
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'indigo',
  'purple',
  'pink',
  'brown',
  'slate',
];

export const DEFAULT_CATEGORY_KEYS: readonly DefaultCategoryKey[] = ['general', 'groceries', 'personal', 'work', 'ideas'];

/**
 * What a synced note or category may hold; the Firestore rules allow the same. The body is far above the 10,000
 * characters one can type, because turning a full checklist into text can reach about 250,000, and a body the rules
 * refused would never be backed up.
 */
export const NOTE_SYNC_LIMITS = {
  title: 200,
  body: 300_000,
  items: MAX_ITEMS,
  itemText: MAX_ITEM_TEXT,
  categoryName: 60,
  icon: 40,
  id: 64,
} as const;
