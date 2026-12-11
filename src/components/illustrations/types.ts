import type { IllustrationColors } from '@/theme';

/** Which empty-state illustration to draw. */
export type IllustrationKind = 'allClear' | 'noResults' | 'noNotes' | 'noArchived' | 'noHistory' | 'noCategories';

/** Every illustration draws from its colours (resolved for the scheme) at a size in points. */
export type IllustrationProps = {
  colors: IllustrationColors;
  size: number;
};
