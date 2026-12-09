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
