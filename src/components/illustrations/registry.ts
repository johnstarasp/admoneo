import type { ComponentType } from 'react';

import { AllClearIllustration } from './AllClearIllustration';
import { NoArchivedIllustration } from './NoArchivedIllustration';
import { NoCategoriesIllustration } from './NoCategoriesIllustration';
import { NoHistoryIllustration } from './NoHistoryIllustration';
import { NoNotesIllustration } from './NoNotesIllustration';
import { NoResultsIllustration } from './NoResultsIllustration';
import type { IllustrationKind, IllustrationProps } from './types';

/** Each empty-state illustration by kind. */
export const ILLUSTRATIONS: Record<IllustrationKind, ComponentType<IllustrationProps>> = {
  allClear: AllClearIllustration,
  noResults: NoResultsIllustration,
  noNotes: NoNotesIllustration,
  noArchived: NoArchivedIllustration,
  noHistory: NoHistoryIllustration,
  noCategories: NoCategoriesIllustration,
};
