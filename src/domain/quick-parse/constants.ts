import type { TimeOfDay } from '../types';

import type { Period } from './types';

/** A day or repeat with no time of its own. */
export const DEFAULT_TIME: TimeOfDay = { hour: 9, minute: 0 };

/** A part of the day with no clock time ("tomorrow evening"); evening matches the quick chips' 20:00. */
export const PERIOD_TIME: Record<Period, TimeOfDay> = {
  morning: { hour: 9, minute: 0 },
  noon: { hour: 12, minute: 0 },
  afternoon: { hour: 15, minute: 0 },
  evening: { hour: 20, minute: 0 },
  night: { hour: 21, minute: 0 },
  midnight: { hour: 0, minute: 0 },
};

/**
 * Daytime reading of an hour 1–11 with no am/pm on a day other than today, or in a repeat:
 * up to this hour it is afternoon (6 → 18:00), from the next it is morning (7 → 07:00).
 */
export const LAST_AFTERNOON_HOUR = 6;

/** "Every N days" the app can repeat on (the Repeat picker's Custom range). */
export const MIN_INTERVAL_DAYS = 2;
export const MAX_INTERVAL_DAYS = 30;

/** How far ahead a date or repeat slot is looked for (a 29 Feb, a 31st after short months). */
export const MAX_YEARS_AHEAD = 8;
export const MAX_DAYS_AHEAD = 800;
