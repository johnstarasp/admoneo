/** How far ahead the widget timeline is planned. Past it the widget keeps its last entry until the app runs again. */
export const WIDGET_HORIZON_MS = 48 * 60 * 60_000;

/** Most timeline entries handed to WidgetKit in one write (each is one widget render, done ahead of time). */
export const WIDGET_MAX_ENTRIES = 40;

/** The widget shows at most this many of today's upcoming reminders (Medium). */
export const WIDGET_MAX_ROWS = 3;

/**
 * Today's upcoming reminders handed to the widget beyond the ones it shows: they move up when one is marked done on
 * the widget itself, before the app has run again.
 */
export const WIDGET_SPARE_ROWS = 3;

/** The Lock Screen countdown starts by itself when Next up is due within this window. */
export const COUNTDOWN_AUTO_WINDOW_MS = 60 * 60_000;

/** A countdown still showing this long after its time is ended the next time the app runs. */
export const COUNTDOWN_END_GRACE_MS = 5 * 60_000;
