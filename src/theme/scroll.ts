/** Owner rule: no scroll bars anywhere in the app. Spread on every scrolling view: `<FlashList {...NO_SCROLL_BARS} …>`. */
export const NO_SCROLL_BARS = { showsVerticalScrollIndicator: false, showsHorizontalScrollIndicator: false } as const;
