import type { Weekday } from '@/domain/types';

import type { RepeatKind } from './repeat-setting';

/**
 * Narrowest segment (pt per unit of font scale) that still fits "Notification" / "Ειδοποίηση" and its
 * icon on one line at the 0.8 shrink floor. Narrower (very large Dynamic Type on a small phone), the
 * segments stack instead of truncating.
 */
export const MIN_SEGMENT_WIDTH = 96;

export const REPEAT_KINDS: readonly RepeatKind[] = ['never', 'daily', 'weekdays', 'weekly', 'monthly', 'everyNDays'];
// Monday first, as in Greece and most of Europe.
export const WEEK: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 0];
/** A new "every N days" repeat starts at every 2 days. */
export const DEFAULT_INTERVAL = 2;
