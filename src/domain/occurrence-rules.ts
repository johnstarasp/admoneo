import { occurrenceId } from './ids';
import { currentTimeZone, isOnSchedule, localSlotOf, nextTimes, startOfMinute } from './recurrence';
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

/** `completedAt` records when it was skipped, so a skip ahead of time shows in History at once. */
export function skipOccurrence(o: Occurrence, now: number): Occurrence {
  return { ...o, status: 'skipped', completedAt: now, updatedAt: now };
}

/**
 * A fresh pending row. Ids are deterministic (`occurrenceId`), so if a soft-deleted row with
 * the same id exists, upserting this resurrects it (deletedAt null, counters reset).
 */
function newOccurrence(reminderId: string, scheduledAt: number, now: number, zone: string | null): Occurrence {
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
    plannedTz: zone,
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

/** First scheduled time after `after` that no live row stands for yet (skips slots settled ahead of time). */
function firstUnsettledAfter(r: Reminder, after: number, taken: Set<number>): number | undefined {
  let cursor = after;
  for (;;) {
    const chunk = nextTimes(r.schedule, cursor, WALK_CHUNK);
    for (const t of chunk) {
      if (!taken.has(t)) return t;
    }
    if (chunk.length < WALK_CHUNK) return undefined;
    cursor = chunk[chunk.length - 1];
  }
}

/**
 * The single rule that keeps exactly one pending row per active reminder.
 * Idempotent: reconciling the result again yields no upserts.
 *
 * Pending tombstones (left by edits, Stop repeating and Delete reminder) don't count: they never
 * advance the repeat cursor, so a schedule edit that soft-deletes future rows re-plans from the last
 * live row. When a time to create matches such a tombstone's id, that row is resurrected (same id,
 * reset to pending).
 *
 * A tombstone that is not pending (an entry deleted from History) is a settled slot: it is taken
 * and advances the cursor like a live row, so it is never re-created. A one-time reminder whose own
 * row is such a tombstone gets no new row and becomes completed (row done) or stopped.
 *
 * A never-snoozed pending repeat row that is off the schedule is tombstoned and replaced by the
 * on-schedule slot when its own time is still ahead (an edit that left it behind), or — for a row
 * planned in another time zone — when its own time or its local slot is still ahead.
 *
 * Time-zone changes (repeats follow local wall-clock time, spec 7.2): a row whose recorded zone
 * differs from the current one stands for its local slot (`localSlotOf`), so each slot has at most
 * one row and no slot that never existed is backfilled or closed as missed. Rows already alerted and
 * overdue, and snoozed rows, stay as they are (keeping their zone) and keep standing for their slot;
 * replacement rows are planned in the current zone.
 */
export function reconcileReminder(
  r: Reminder,
  existing: Occurrence[],
  now: number,
): { upserts: Occurrence[]; reminder: Reminder } {
  if (r.deletedAt !== null || r.status !== 'active') return { upserts: [], reminder: r };

  const own = existing.filter((o) => o.reminderId === r.id && o.deletedAt === null);
  const settledTombstones = existing.filter(
    (o) => o.reminderId === r.id && o.deletedAt !== null && o.status !== 'pending',
  );
  const zone = currentTimeZone();

  if (r.schedule.type === 'once') {
    const id = occurrenceId(r.id, r.schedule.dueAt);
    // Pending rows of an old series (a repeat turned one-time by Stop repeating on another device,
    // seen after this one planned ahead) must never ring: tombstone them. History rows stay.
    const leftovers = own
      .filter((o) => o.id !== id && o.status === 'pending')
      .map((o) => ({ ...o, deletedAt: now, updatedAt: now }));
    const found = own.find((o) => o.id === id);
    const settled = settledTombstones.find((o) => o.id === id);
    if (!found && settled) {
      const status = settled.status === 'done' ? 'completed' : 'stopped';
      return { upserts: leftovers, reminder: { ...r, status, updatedAt: now } };
    }
    if (!found) return { upserts: [...leftovers, newOccurrence(r.id, r.schedule.dueAt, now, zone)], reminder: r };
    if (found.status === 'done') {
      return { upserts: leftovers, reminder: { ...r, status: 'completed', updatedAt: now } };
    }
    return { upserts: leftovers, reminder: r };
  }

  const schedule = r.schedule;
  // Only rows planned in another time zone are remapped (see localSlotOf); every other row is its own slot.
  const remapped = new Map<string, number>();
  for (const o of own) {
    const t = localSlotOf(schedule, o.scheduledAt, o.plannedTz, zone);
    if (t !== undefined) remapped.set(o.id, t);
  }
  const slot = (o: Occurrence) => remapped.get(o.id) ?? o.scheduledAt;
  const isStale = (o: Occurrence) =>
    o.status === 'pending' &&
    o.snoozeCount === 0 &&
    !isOnSchedule(schedule, o.scheduledAt) &&
    (o.scheduledAt > now || (remapped.has(o.id) && slot(o) > now));
  const stale = own.filter(isStale).map((o) => ({ ...o, deletedAt: now, updatedAt: now }));
  const live = own.filter((o) => !isStale(o));

  const startsAt = startOfMinute(schedule.startsAt);
  // Rows settled ahead of time (done/skipped for a future slot) must not advance the cursor,
  // or the slots between now and them would never be created.
  // A row from another zone counts by its slot or its own time, whichever is later and due.
  const settledSlots = settledTombstones.map((o) => localSlotOf(schedule, o.scheduledAt, o.plannedTz, zone) ?? o.scheduledAt);
  const cursor = live
    .flatMap((o) => [o.scheduledAt, slot(o)])
    .concat(settledSlots)
    .filter((t) => t <= now)
    .reduce((max, t) => Math.max(max, t), startsAt - 1);
  const taken = new Set([...live.map(slot), ...settledSlots]);

  const created = dueTimes(r, cursor, now, MAX_BACKFILL_PERIODS)
    .filter((t) => !taken.has(t))
    .map((t) => newOccurrence(r.id, t, now, zone));
  const upserts = new Map<string, Occurrence>(created.map((o) => [o.id, o]));

  // Close every pending row whose following scheduled time is already due.
  for (const o of [...live, ...created]) {
    if (o.status !== 'pending') continue;
    const following = nextTimes(schedule, slot(o), 1)[0];
    if (following !== undefined && following <= now) {
      upserts.set(o.id, { ...o, status: 'missed', updatedAt: now });
    }
  }

  const merged = new Map<string, Occurrence>(live.map((o) => [o.id, o]));
  upserts.forEach((o, id) => merged.set(id, o));
  const hasPending = [...merged.values()].some((o) => o.status === 'pending');

  if (!hasPending) {
    const latest = Math.max(cursor, ...created.map((o) => o.scheduledAt));
    const next = firstUnsettledAfter(r, Math.max(latest, now), taken);
    if (next !== undefined) {
      const o = newOccurrence(r.id, next, now, zone);
      upserts.set(o.id, o);
    }
  }

  return {
    upserts: [...stale, ...upserts.values()].sort((a, b) => a.scheduledAt - b.scheduledAt),
    reminder: r,
  };
}
