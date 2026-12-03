import { occurrenceId } from './ids';
import { isOnSchedule, nextTimes, startOfMinute } from './recurrence';
import type { Occurrence, Reminder, SnoozeMinutes } from './types';

/** Missed-occurrence backfill is capped to the most recent N periods. */
export const MAX_BACKFILL_PERIODS = 30;
const WALK_CHUNK = 64;

/**
 * Pushes the alert `minutes` later. A not-yet-fired occurrence moves from its own fireAt (never
 * earlier than planned); a fired/overdue one re-rings `minutes` from now — or from `at`, when the
 * snooze was tapped earlier than it is applied (a native alarm snooze drained later, which native
 * already re-rings at `at + minutes`).
 */
export function snooze(o: Occurrence, minutes: SnoozeMinutes, now: number, at: number = now): Occurrence {
  return { ...o, fireAt: Math.max(o.fireAt, at) + minutes * 60_000, snoozeCount: o.snoozeCount + 1, updatedAt: now };
}

export function complete(o: Occurrence, now: number): Occurrence {
  return { ...o, status: 'done', completedAt: now, updatedAt: now };
}

export function skipOccurrence(o: Occurrence, now: number): Occurrence {
  return { ...o, status: 'skipped', updatedAt: now };
}

/**
 * A fresh pending row. Ids are deterministic (`occurrenceId`), so if a soft-deleted row with
 * the same id exists, upserting this resurrects it (deletedAt null, counters reset).
 */
function newOccurrence(reminderId: string, scheduledAt: number, now: number): Occurrence {
  return {
    id: occurrenceId(reminderId, scheduledAt),
    reminderId,
    scheduledAt,
    fireAt: scheduledAt,
    status: 'pending',
    snoozeCount: 0,
    completedAt: null,
    updatedAt: now,
    deletedAt: null,
  };
}

/** All scheduled times in (after, now], keeping only the most recent `keep`. */
function dueTimes(r: Reminder, after: number, now: number, keep: number): number[] {
  const out: number[] = [];
  let cursor = after;
  for (;;) {
    const chunk = nextTimes(r.schedule, cursor, WALK_CHUNK);
    for (const t of chunk) {
      if (t > now) return out;
      out.push(t);
      if (out.length > keep) out.shift();
    }
    if (chunk.length < WALK_CHUNK) return out;
    cursor = chunk[chunk.length - 1];
  }
}

/** First scheduled time after `after` that has no live row yet (skips slots settled ahead of time). */
function firstUnsettledAfter(r: Reminder, after: number, liveIds: Set<string>): number | undefined {
  let cursor = after;
  for (;;) {
    const chunk = nextTimes(r.schedule, cursor, WALK_CHUNK);
    for (const t of chunk) {
      if (!liveIds.has(occurrenceId(r.id, t))) return t;
    }
    if (chunk.length < WALK_CHUNK) return undefined;
    cursor = chunk[chunk.length - 1];
  }
}

/**
 * The single rule that keeps exactly one pending row per active reminder.
 * Idempotent: reconciling the result again yields no upserts.
 *
 * Only live rows (deletedAt === null) count: tombstones never advance the repeat cursor, so a
 * schedule edit that soft-deletes future rows re-plans from the last live row. When a time to
 * create matches a tombstone's id, that row is resurrected (same id, reset to pending).
 *
 * A future, never-snoozed pending repeat row that is no longer on the schedule (its absolute
 * instant was computed in another time zone) is tombstoned and replaced by the on-schedule slot.
 */
export function reconcileReminder(
  r: Reminder,
  existing: Occurrence[],
  now: number,
): { upserts: Occurrence[]; reminder: Reminder } {
  if (r.deletedAt !== null || r.status !== 'active') return { upserts: [], reminder: r };

  const own = existing.filter((o) => o.reminderId === r.id && o.deletedAt === null);

  if (r.schedule.type === 'once') {
    const id = occurrenceId(r.id, r.schedule.dueAt);
    const found = own.find((o) => o.id === id);
    if (!found) return { upserts: [newOccurrence(r.id, r.schedule.dueAt, now)], reminder: r };
    if (found.status === 'done') {
      return { upserts: [], reminder: { ...r, status: 'completed', updatedAt: now } };
    }
    return { upserts: [], reminder: r };
  }

  const schedule = r.schedule;
  const isStale = (o: Occurrence) =>
    o.status === 'pending' && o.snoozeCount === 0 && o.scheduledAt > now && !isOnSchedule(schedule, o.scheduledAt);
  const stale = own.filter(isStale).map((o) => ({ ...o, deletedAt: now, updatedAt: now }));
  const live = own.filter((o) => !isStale(o));

  const startsAt = startOfMinute(schedule.startsAt);
  // Rows settled ahead of time (done/skipped for a future slot) must not advance the cursor,
  // or the slots between now and them would never be created.
  const cursor = live
    .filter((o) => o.scheduledAt <= now)
    .reduce((max, o) => Math.max(max, o.scheduledAt), startsAt - 1);
  const liveIds = new Set(live.map((o) => o.id));

  const created = dueTimes(r, cursor, now, MAX_BACKFILL_PERIODS).map((t) => newOccurrence(r.id, t, now));
  const upserts = new Map<string, Occurrence>(created.map((o) => [o.id, o]));

  // Close every pending row whose following scheduled time is already due.
  for (const o of [...live, ...created]) {
    if (o.status !== 'pending') continue;
    const following = nextTimes(r.schedule, o.scheduledAt, 1)[0];
    if (following !== undefined && following <= now) {
      upserts.set(o.id, { ...o, status: 'missed', updatedAt: now });
    }
  }

  const merged = new Map<string, Occurrence>(live.map((o) => [o.id, o]));
  upserts.forEach((o, id) => merged.set(id, o));
  const hasPending = [...merged.values()].some((o) => o.status === 'pending');

  if (!hasPending) {
    const latest = Math.max(cursor, ...created.map((o) => o.scheduledAt));
    const next = firstUnsettledAfter(r, Math.max(latest, now), liveIds);
    if (next !== undefined) {
      const o = newOccurrence(r.id, next, now);
      upserts.set(o.id, o);
    }
  }

  return {
    upserts: [...stale, ...upserts.values()].sort((a, b) => a.scheduledAt - b.scheduledAt),
    reminder: r,
  };
}
