/** Data changes within this window are written to the widget once (a sync pull, several quick edits). */
export const WIDGET_WRITE_DEBOUNCE_MS = 800;

/** First widget write after launch: after the launch work (first refresh, first screen), never on its path. */
export const WIDGET_LAUNCH_DELAY_MS = 1500;

/** Widget buttons (Done) run on iOS 17 and later; earlier, a tap anywhere opens the app. */
export const MIN_INTERACTIVE_WIDGET_IOS = 17;

/**
 * While the app is open, a running Lock Screen countdown is ended this long after its time (0:00): a JS timer does
 * not fire early, the margin only keeps the end check on the far side of the time.
 */
export const COUNTDOWN_END_MARGIN_MS = 250;

/** Longest single wait for that end (a timer's delay must stay within 2^31 ms); a longer one simply waits again. */
export const COUNTDOWN_END_MAX_WAIT_MS = 24 * 60 * 60_000;
