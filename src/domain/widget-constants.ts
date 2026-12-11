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

/**
 * Most countdown moments remembered as dismissed (stopped in the app or swiped away). Past ones are dropped anyway;
 * this only bounds the list if many future ones are dismissed.
 */
export const COUNTDOWN_MAX_DISMISSED = 20;
