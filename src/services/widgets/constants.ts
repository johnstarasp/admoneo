/** Data changes within this window are written to the widget once (a sync pull, several quick edits). */
export const WIDGET_WRITE_DEBOUNCE_MS = 800;

/** First widget write after launch: after the launch work (first refresh, first screen), never on its path. */
export const WIDGET_LAUNCH_DELAY_MS = 1500;
