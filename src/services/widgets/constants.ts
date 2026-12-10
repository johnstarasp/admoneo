/** Data changes within this window are written to the widget once (a sync pull, several quick edits). */
export const WIDGET_WRITE_DEBOUNCE_MS = 800;

/** First widget write after launch: after the launch work (first refresh, first screen), never on its path. */
export const WIDGET_LAUNCH_DELAY_MS = 1500;

/** Widget buttons (Done) run on iOS 17 and later; earlier, a tap anywhere opens the app. */
export const MIN_INTERACTIVE_WIDGET_IOS = 17;
