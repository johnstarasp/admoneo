import { space } from '@/theme';

/**
 * Bottom padding for a scroll view inside a tab. On iOS `contentInsetAdjustmentBehavior="automatic"`
 * already insets the content by the tab bar and home indicator, so adding the safe-area inset again left a
 * large empty band at the end of the list; elsewhere there is no automatic inset.
 */
export const listBottomPadding = (os: string, bottomInset: number): number =>
  os === 'ios' ? space.xl : bottomInset + space.xl;
