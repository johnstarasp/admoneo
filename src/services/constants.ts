/**
 * A Siri request handled later than this after it was made (the app was not opened in time) no longer saves or moves
 * the screen by itself: an Add reminder opens filled in, the others are dropped.
 */
export const SIRI_REQUEST_FRESH_MS = 10 * 60_000;
