import type { HomeItem } from './home';
import { occurrenceId } from './ids';
import { currentTimeZone, localSlotOf, nextTimes } from './recurrence';
import type { AlertMode, Reminder, SnoozeMinutes } from './types';

export type PlannedAlert = {
  id: string;
  reminderId: string;
  occurrenceScheduledAt: number;
  fireAt: number;
  title: string;
  body: string | null;
  mode: AlertMode;
  /** The reminder's snooze length: a native alarm re-rings by it without JS. */
  snoozeMinutes: SnoozeMinutes;
  /** Times this occurrence was snoozed (0 for a lookahead slot); the Android alarm shows it. */
  snoozeCount: number;
};

/** iOS caps pending notifications at 64; keep headroom. */
export const MAX_PLANNED_ALERTS = 48;
export const PER_REMINDER_LOOKAHEAD = 8;

const isLive = (r: Reminder) => r.deletedAt === null && r.status === 'active';

export function buildAlertPlan(
  items: HomeItem[],
  reminders: Reminder[],
  now: number,
  alarmSupported: boolean,
): PlannedAlert[] {
  const modeOf = (r: Reminder): AlertMode => (alarmSupported ? r.alertMode : 'notification');
  const alert = (r: Reminder, scheduledAt: number, fireAt: number, id: string, snoozeCount = 0): PlannedAlert => ({
    id,
    reminderId: r.id,
    occurrenceScheduledAt: scheduledAt,
    fireAt,
    title: r.title,
    body: r.note,
    mode: modeOf(r),
    snoozeMinutes: r.snoozeMinutes,
    snoozeCount,
  });

  const plan: PlannedAlert[] = [];
  const taken = new Set<string>();
  const latestPending = new Map<string, number>();
  const zone = currentTimeZone();

  for (const { reminder: r, occurrence: o } of items) {
    if (!isLive(r) || o.deletedAt !== null || o.reminderId !== r.id) continue;
    // Any live row claims its slot, so lookahead never re-plans an occurrence already done/skipped.
    // A row planned in another time zone claims the local slot it stands for, too.
    const slot = localSlotOf(r.schedule, o.scheduledAt, o.plannedTz, zone) ?? o.scheduledAt;
    taken.add(o.id);
    taken.add(occurrenceId(r.id, slot));
    if (o.status !== 'pending') continue;
    latestPending.set(r.id, Math.max(latestPending.get(r.id) ?? -Infinity, o.scheduledAt, slot));
    if (o.fireAt > now) plan.push(alert(r, o.scheduledAt, o.fireAt, o.id, o.snoozeCount));
  }

  for (const r of reminders) {
    if (!isLive(r) || r.schedule.type !== 'repeat') continue;
    const after = Math.max(now, latestPending.get(r.id) ?? -Infinity);
    for (const t of nextTimes(r.schedule, after, PER_REMINDER_LOOKAHEAD - 1)) {
      const id = occurrenceId(r.id, t);
      if (taken.has(id)) continue;
      taken.add(id);
      plan.push(alert(r, t, t, id));
    }
  }

  return plan
    .sort((a, b) => a.fireAt - b.fireAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, MAX_PLANNED_ALERTS);
}
