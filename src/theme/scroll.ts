/** Owner rule: no scroll bars anywhere in the app. Spread on every scrolling view: `<FlashList {...NO_SCROLL_BARS} …>`. */
export const NO_SCROLL_BARS = { showsVerticalScrollIndicator: false, showsHorizontalScrollIndicator: false } as const;

/**
 * Spread on every page that holds a reorderable list (`<ScrollViewContainer {...DRAG_SCROLL_INSETS} …>`). A drag
 * turns the page's scrolling off; with "automatic" iOS insets the content only along scrollable axes, so the header's
 * top inset vanished mid-drag, the list jumped up under the (search) header and the lifted row showed as a thin strip.
 * "always" keeps the header and tab bar insets whether or not the page can scroll.
 */
export const DRAG_SCROLL_INSETS = { contentInsetAdjustmentBehavior: 'always' } as const;
