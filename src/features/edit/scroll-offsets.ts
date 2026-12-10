import { space } from '@/theme';

/**
 * How far above the keyboard a focused input must end. With the keyboard up, the sticky footer sits on it
 * lifted by its height minus the trimmed safe-area padding (`opened` offset = bottomPadding − sm), so only
 * that part covers the form; a small gap is added on top. Without a sticky footer (large text, nothing to
 * show) the keyboard covers the spacer and only the gap remains. Counting the whole footer plus its padding
 * scrolled the form further than needed, past the title on small screens.
 */
export const keyboardBottomOffset = (footerHeight: number, footerBottomPadding: number, sticky: boolean): number => {
  if (!sticky) return space.sm;
  return Math.max(0, footerHeight - (footerBottomPadding - space.sm)) + space.sm;
};

/**
 * Where to scroll so a card that just opened (the inline calendar) is fully in view, or null when it already is.
 * Scrolls only as far as needed for the card's bottom plus `gap` to reach the viewport's bottom; a card taller
 * than the viewport is aligned by its top instead, so its start is never scrolled out of sight.
 */
export const revealOffset = (top: number, height: number, scrollY: number, viewport: number, gap: number): number | null => {
  const target = Math.min(top + height + gap - viewport, top - gap);
  return target > scrollY ? target : null;
};

/**
 * Where to scroll so a card that appeared under a focused input (the quick add chip) clears the keyboard, or null
 * when it already does. All positions are in the same coordinates (a sheet's own): the card's `top` and `bottom`,
 * the scroll view's `viewTop`, and `screenBottom`, the edge the keyboard rises from. `bottomOffset` is the room kept
 * above the keyboard (keyboardBottomOffset). A card taller than the room left is aligned by its top instead, so its
 * start never scrolls out of sight.
 */
export const aboveKeyboardOffset = (
  card: { top: number; bottom: number },
  viewTop: number,
  screenBottom: number,
  keyboardHeight: number,
  bottomOffset: number,
  scrollY: number,
): number | null => {
  if (keyboardHeight <= 0) return null;
  const overflow = card.bottom - (screenBottom - keyboardHeight - bottomOffset);
  const shift = Math.min(overflow, card.top - viewTop - space.sm);
  return shift > 0 ? scrollY + shift : null;
};
