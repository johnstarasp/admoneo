import type { Occurrence } from './types';

/**
 * The next pending occurrence of a series by its slot (scheduledAt), ignoring snoozes: a snooze pushes
 * fireAt past later slots but is still the earlier occurrence. Stop-repeating keeps exactly this one,
 * and the prompt that announces it names the same row.
 */
export function nextPendingBySlot(occurrences: readonly Occurrence[]): Occurrence | null {
  let next: Occurrence | null = null;
  for (const o of occurrences) {
    if (o.deletedAt !== null || o.status !== 'pending') continue;
    if (next === null || o.scheduledAt < next.scheduledAt) next = o;
  }
  return next;
}
