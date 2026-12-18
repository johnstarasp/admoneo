import { space } from '@/theme';

import { SELECTION_BAR_HEIGHT } from './constants';

/** Where the selection bar and the Undo bar sit: just above the tab bar. */
export const selectionBarBottom = (bottomInset: number): number => bottomInset + space.md;

/** Extra bottom padding a list needs while the selection bar covers its end. */
export const selectionListPadding = (selecting: boolean): number => (selecting ? SELECTION_BAR_HEIGHT + space.md : 0);
