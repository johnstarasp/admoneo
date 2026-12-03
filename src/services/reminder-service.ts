import { notifyChanged } from '@/data/changes';
import type { Db } from '@/data/db/types';
import type { OccurrenceRepository } from '@/data/occurrence-repository';
import type { ReminderRepository } from '@/data/reminder-repository';
import { buildAlertPlan } from '@/domain/alert-plan';
import { HISTORY_RETENTION_DAYS, isInHistoryWindow } from '@/domain/history';
import type { HomeItem } from '@/domain/home';
import { newId, parseOccurrenceId } from '@/domain/ids';
import { complete, reconcileReminder, skipOccurrence, snooze } from '@/domain/occurrence-rules';
import { isOnSchedule } from '@/domain/recurrence';
import type { AlertMode, Occurrence, Reminder, Result, Schedule, SnoozeMinutes } from '@/domain/types';

import type { AlertScheduler } from './alert-scheduler';
import { telemetry } from './telemetry';

export type ReminderDraft = {
  title: string;
  note: string | null;
  alertMode: AlertMode;
  schedule: Schedule;
  snoozeMinutes: SnoozeMinutes;
};

export type ReminderServiceDeps = {
  db: Db;
  reminders: ReminderRepository;
  occurrences: OccurrenceRepository;
  scheduler: AlertScheduler;
  clock: () => number;
};

const DAY_MS = 86_400_000;

/** Fixed reference day for every-N cycle phases (a calendar date, compared as UTC Y/M/D). */
const PHASE_EPOCH_DAY = Date.UTC(2000, 0, 1);

/** Which day of its cycle `startsAt` falls on: equal for any two start days the cycle shares. */
function cyclePhase(startsAt: number, interval: number): number {
  const d = new Date(startsAt);
  const days = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - PHASE_EPOCH_DAY) / DAY_MS);
  return ((days % interval) + interval) % interval;
}

/**
 * Identity of a schedule for change detection. A repeat's raw startsAt is not compared (the editor
 * sends the next occurrence each save); only an every-N cycle's phase is, so moving its start day
 * counts as a change.
 */
function scheduleKey(s: Schedule): string {
  if (s.type === 'once') return `once:${s.dueAt}`;
  const r = s.rule;
  const time = `${r.time.hour}:${r.time.minute}`;
  switch (r.kind) {
    case 'weekly':
      return `weekly:${[...r.days].sort((a, b) => a - b).join(',')}@${time}`;
    case 'monthly':
      return `monthly:${r.dayOfMonth}@${time}`;
    case 'everyNDays':
      return `everyNDays:${r.interval}/${cyclePhase(s.startsAt, r.interval)}@${time}`;
    default:
      return `${r.kind}@${time}`;
  }
}

/** New series never backfill: a repeat starts no earlier than `now`. */
function startingNoEarlierThan(s: Schedule, now: number): Schedule {
  return s.type === 'repeat' ? { ...s, startsAt: Math.max(s.startsAt, now) } : s;
}

function join(os: Occurrence[], rs: Reminder[]): HomeItem[] {
  const byId = new Map(rs.map((r) => [r.id, r]));
  const out: HomeItem[] = [];
  for (const occurrence of os) {
    const reminder = byId.get(occurrence.reminderId);
    if (reminder) out.push({ reminder, occurrence });
  }
  return out;
}

/**
 * The only place app state changes. Each mutation reconciles the reminder with the domain rules,
 * persists, re-plans alerts and notifies listeners. All operations run one at a time.
 */
export class ReminderService {
  private tail: Promise<void> = Promise.resolve();

  constructor(private readonly deps: ReminderServiceDeps) {}

  create(d: ReminderDraft): Promise<Result<Reminder, 'emptyTitle'>> {
    return this.serial(async () => {
      const title = d.title.trim();
      if (title === '') return { ok: false, error: 'emptyTitle' };
      const now = this.deps.clock();
      const reminder: Reminder = {
        id: newId(),
        title,
        note: d.note,
        alertMode: d.alertMode,
        schedule: startingNoEarlierThan(d.schedule, now),
        snoozeMinutes: d.snoozeMinutes,
        status: 'active',
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      return { ok: true, value: await this.mutate(now, () => this.persistReconciled(reminder, [], now, true)) };
    });
  }

  /** Edits the whole series. A changed schedule discards all pending rows and re-plans from its start (never before now). */
  update(id: string, d: ReminderDraft): Promise<Result<Reminder, 'emptyTitle' | 'notFound'>> {
    return this.serial(async () => {
      const title = d.title.trim();
      if (title === '') return { ok: false, error: 'emptyTitle' };
      const existing = await this.deps.reminders.get(id);
      if (!existing) return { ok: false, error: 'notFound' };
      const now = this.deps.clock();

      let { schedule, status } = existing;
      const scheduleChanged = scheduleKey(d.schedule) !== scheduleKey(existing.schedule);
      if (scheduleChanged) {
        schedule = startingNoEarlierThan(d.schedule, now);
        status = 'active';
      }
      const reminder: Reminder = {
        ...existing,
        title,
        note: d.note,
        alertMode: d.alertMode,
        snoozeMinutes: d.snoozeMinutes,
        schedule,
        status,
        updatedAt: now,
      };
      const value = await this.mutate(now, async () => {
        if (scheduleChanged) await this.deps.occurrences.softDeleteFuturePending(id, 0, now);
        return this.persistReconciled(reminder, [], now, true);
      });
      return { ok: true, value };
    });
  }

  /** Done: completes a one-time reminder, or just this occurrence of a repeat. Idempotent. */
  markDone(occId: string): Promise<void> {
    return this.serial(async () => {
      const now = this.deps.clock();
      const target = await this.resolve(occId);
      if (!target) return;
      const { reminder, occurrence } = target;
      if (occurrence.status !== 'pending' && occurrence.status !== 'missed') return;
      await this.mutate(now, () => this.persistReconciled(reminder, [complete(occurrence, now)], now, false));
    });
  }

  snooze(occId: string): Promise<void> {
    return this.serial(async () => {
      const now = this.deps.clock();
      const target = await this.resolve(occId);
      if (!target) return;
      const { reminder, occurrence } = target;
      if (reminder.status !== 'active' || occurrence.status !== 'pending') return;
      await this.mutate(now, () => this.persistReconciled(reminder, [snooze(occurrence, reminder.snoozeMinutes, now)], now, false));
    });
  }

  /** "Skip this one" — repeats only; a no-op for one-time reminders. */
  skip(occId: string): Promise<void> {
    return this.serial(async () => {
      const now = this.deps.clock();
      const target = await this.resolve(occId);
      if (!target) return;
      const { reminder, occurrence } = target;
      if (reminder.schedule.type !== 'repeat' || occurrence.status !== 'pending') return;
      await this.mutate(now, () => this.persistReconciled(reminder, [skipOccurrence(occurrence, now)], now, false));
    });
  }

  /** Deletes the reminder (whole series) with a tombstone; its pending rows go too. */
  deleteReminder(id: string): Promise<void> {
    return this.serial(async () => {
      const existing = await this.deps.reminders.get(id);
      if (!existing) return;
      const now = this.deps.clock();
      await this.mutate(now, async () => {
        await this.deps.occurrences.softDeleteFuturePending(id, 0, now);
        await this.deps.reminders.softDelete(id, now);
      });
    });
  }

  /** Ends a repeating series: no further occurrences, history is kept. */
  stopRepeating(id: string): Promise<void> {
    return this.serial(async () => {
      const existing = await this.deps.reminders.get(id);
      if (!existing || existing.schedule.type !== 'repeat' || existing.status !== 'active') return;
      const now = this.deps.clock();
      await this.mutate(now, async () => {
        await this.deps.occurrences.softDeleteFuturePending(id, 0, now);
        await this.deps.reminders.upsert({ ...existing, status: 'stopped', updatedAt: now });
      });
    });
  }

  /** Reconciles every active reminder, prunes old history and re-plans alerts. */
  refresh(): Promise<void> {
    return this.serial(async () => {
      const now = this.deps.clock();
      await this.mutate(now, async () => {
        for (const r of await this.deps.reminders.listActive()) {
          const existing = await this.deps.occurrences.listForReminder(r.id);
          const { upserts, reminder } = reconcileReminder(r, existing, now);
          await this.deps.occurrences.upsertMany(upserts, { inTransaction: true });
          if (reminder !== r) await this.deps.reminders.upsert(reminder);
        }
        await this.deps.occurrences.pruneBefore(now - HISTORY_RETENTION_DAYS * DAY_MS);
      });
    });
  }

  /** Pending occurrences plus done ones (buildHome picks today's), for non-deleted reminders. */
  loadHomeItems(): Promise<HomeItem[]> {
    return this.serial(async () => {
      const now = this.deps.clock();
      const [reminders, pending, past] = await Promise.all([
        this.deps.reminders.listAll(),
        this.deps.occurrences.listPending(),
        this.deps.occurrences.listPast(now - HISTORY_RETENTION_DAYS * DAY_MS),
      ]);
      return join([...pending, ...past.filter((o) => o.status === 'done')], reminders);
    });
  }

  /**
   * Non-pending live occurrences within the retention window whose history moment has arrived (done
   * early counts at once; skipped/missed future rows do not), with their non-deleted reminders.
   */
  loadHistoryItems(): Promise<HomeItem[]> {
    return this.serial(async () => {
      const now = this.deps.clock();
      const [reminders, past] = await Promise.all([
        this.deps.reminders.listAll(),
        this.deps.occurrences.listPast(now - HISTORY_RETENTION_DAYS * DAY_MS),
      ]);
      return join(past.filter((o) => isInHistoryWindow(o, now)), reminders);
    });
  }

  /** Live (non-tombstoned) occurrences of one reminder, oldest first. */
  loadReminderOccurrences(id: string): Promise<Occurrence[]> {
    return this.serial(async () => (await this.deps.occurrences.listForReminder(id)).filter((o) => o.deletedAt === null));
  }

  get(id: string): Promise<Reminder | null> {
    return this.serial(() => this.deps.reminders.get(id));
  }

  /** Runs `op` after every previously queued op settles; a failure never blocks the queue. */
  private serial<T>(op: () => Promise<T>): Promise<T> {
    const run = this.tail.then(op);
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  /**
   * Finds the occurrence for `reminderId@scheduledAt`, materializing a fresh pending one when it
   * does not exist yet (or only as a tombstone) and the time is on the reminder's schedule.
   */
  private async resolve(occId: string): Promise<{ reminder: Reminder; occurrence: Occurrence } | null> {
    const parsed = parseOccurrenceId(occId);
    if (!parsed) return null;
    const { reminderId, scheduledAt } = parsed;

    const reminder = await this.deps.reminders.get(reminderId);
    if (!reminder) return null;
    const stored = await this.deps.occurrences.get(occId);
    if (stored && stored.deletedAt === null) return { reminder, occurrence: stored };
    if (reminder.status !== 'active' || !isOnSchedule(reminder.schedule, scheduledAt)) return null;
    return {
      reminder,
      occurrence: {
        id: occId,
        reminderId,
        scheduledAt,
        fireAt: scheduledAt,
        status: 'pending',
        snoozeCount: 0,
        completedAt: null,
        updatedAt: this.deps.clock(),
        deletedAt: null,
      },
    };
  }

  /**
   * Runs `write` in one transaction, then always re-plans alerts — even when the write fails, so
   * native alerts never drift from the database. Listeners are notified only on success.
   */
  private async mutate<T>(now: number, write: () => Promise<T>): Promise<T> {
    let out!: T;
    try {
      await this.deps.db.withTransactionAsync(async () => {
        out = await write();
      });
    } finally {
      await this.reschedule(now);
    }
    notifyChanged();
    return out;
  }

  /** Reconciles `reminder` with its stored rows overlaid by `changed` and writes the result. Call inside `mutate`. */
  private async persistReconciled(
    reminder: Reminder,
    changed: Occurrence[],
    now: number,
    reminderDirty: boolean,
  ): Promise<Reminder> {
    const stored = await this.deps.occurrences.listForReminder(reminder.id);
    const merged = new Map(stored.map((o) => [o.id, o]));
    for (const o of changed) merged.set(o.id, o);
    const result = reconcileReminder(reminder, [...merged.values()], now);

    const writes = new Map(changed.map((o) => [o.id, o]));
    for (const o of result.upserts) writes.set(o.id, o);
    await this.deps.occurrences.upsertMany([...writes.values()], { inTransaction: true });
    if (reminderDirty || result.reminder !== reminder) await this.deps.reminders.upsert(result.reminder);
    return result.reminder;
  }

  /**
   * Whether a presented banner's occurrence is known to be settled, so the banner can go: its
   * reminder is deleted/stopped/completed, or its row is tombstoned, done/skipped/missed, or snoozed
   * with the re-ring still ahead (which presents a new banner). Anything unknown — a malformed id,
   * an unknown reminder, or no row (a lookahead slot that rang before reconcile) — is kept.
   */
  private async isSettled(id: string, now: number): Promise<boolean> {
    const parsed = parseOccurrenceId(id);
    if (!parsed) return false;
    const reminder = await this.deps.reminders.getIncludingDeleted(parsed.reminderId);
    if (!reminder) return false;
    if (reminder.deletedAt !== null || reminder.status !== 'active') return true;
    const o = await this.deps.occurrences.get(id);
    if (!o) return false;
    if (o.deletedAt !== null || o.status !== 'pending') return true;
    return o.snoozeCount > 0 && o.fireAt > now;
  }

  /** Native/IO boundary: failures are reported, never thrown — the next refresh re-plans. */
  private async reschedule(now: number): Promise<void> {
    try {
      // Future settled rows (done/skipped ahead of time) keep lookahead from re-planning their slot.
      const [active, pending, settledAhead] = await Promise.all([
        this.deps.reminders.listActive(),
        this.deps.occurrences.listPending(),
        this.deps.occurrences.listPast(now),
      ]);
      const items = join([...pending, ...settledAhead], active);
      const plan = buildAlertPlan(items, active, now, this.deps.scheduler.isAlarmSupported());
      // Done/Snooze/Skip/Delete/Stop/Edit from the app clears the banner too (spec 7.2).
      const dismiss = new Set<string>();
      for (const id of await this.deps.scheduler.presentedOccurrenceIds()) {
        if (await this.isSettled(id, now)) dismiss.add(id);
      }
      await this.deps.scheduler.apply(plan, dismiss);
    } catch (e) {
      telemetry.captureException(e, { op: 'alerts.reschedule' });
    }
  }
}
