import { AppliedActionRepository } from '@/data/applied-action-repository';
import { notifyChanged } from '@/data/changes';
import { createSerialQueue, type SerialQueue } from '@/data/db/serial-queue';
import type { Db } from '@/data/db/types';
import type { OccurrenceRepository } from '@/data/occurrence-repository';
import type { ReminderRepository } from '@/data/reminder-repository';
import { SyncRepository } from '@/data/sync-repository';
import { buildAlertPlan, type PlannedAlert } from '@/domain/alert-plan';
import { noteReminderState, type NoteReminderState } from '@/domain/checklist';
import { HISTORY_RETENTION_DAYS, isInHistoryWindow } from '@/domain/history';
import { startOfDay, type HomeItem } from '@/domain/home';
import { newId, occurrenceId, parseOccurrenceId } from '@/domain/ids';
import { nextPendingBySlot } from '@/domain/next-occurrence';
import { complete, reconcileReminder, skipOccurrence, snooze } from '@/domain/occurrence-rules';
import { currentTimeZone, isOnSchedule, localSlotOf, startOfMinute } from '@/domain/recurrence';
import type { AlertMode, Occurrence, Reminder, Result, Schedule, SnoozeMinutes } from '@/domain/types';

import type { AlertScheduler } from './alert-scheduler';
import type { PulledChanges } from './sync/remote-store';
import { telemetry } from './telemetry';

export type ReminderDraft = {
  title: string;
  note: string | null;
  alertMode: AlertMode;
  schedule: Schedule;
  snoozeMinutes: SnoozeMinutes;
  /** The note the reminder is made from. Only `create` reads it; `update` never changes the link. */
  noteId?: string | null;
};

export type { NoteReminderState };
export type NoteReminder = { reminder: Reminder; state: NoteReminderState };

/** `duplicate`: an action key already applied; `ignored`: nothing to snooze (settled, unknown). */
export type SnoozeOutcome = 'snoozed' | 'ignored' | 'duplicate';
/** `duplicate`: an action key already applied; `ignored`: nothing to complete (settled, unknown). */
export type DoneOutcome = 'done' | 'ignored' | 'duplicate';

/** The rows of every reminder a bulk action touched, as they were before it. Empty when nothing changed. */
export type ReminderSnapshot = { reminders: Reminder[]; occurrences: Occurrence[] };

export type ReminderServiceDeps = {
  db: Db;
  reminders: ReminderRepository;
  occurrences: OccurrenceRepository;
  scheduler: AlertScheduler;
  clock: () => number;
  /** The connection's write queue, shared with NoteService (one is made when left out, for tests). */
  queue?: SerialQueue;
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

/**
 * New series never backfill: a repeat starts no earlier than the current minute (a slot in the
 * minute it is saved still counts), always on a whole minute.
 */
function startingNoEarlierThan(s: Schedule, now: number): Schedule {
  return s.type === 'repeat' ? { ...s, startsAt: startOfMinute(Math.max(s.startsAt, now)) } : s;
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
  private readonly queue: SerialQueue;
  /** The last plan handed to the scheduler (includes lookahead slots that have no row yet). */
  private lastPlan: PlannedAlert[] = [];
  private readonly appliedActions: AppliedActionRepository;
  private readonly sync: SyncRepository;

  constructor(private readonly deps: ReminderServiceDeps) {
    this.queue = deps.queue ?? createSerialQueue();
    this.appliedActions = new AppliedActionRepository(deps.db);
    this.sync = new SyncRepository(deps.db);
  }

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
        noteId: d.noteId ?? null,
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
      const affected = await this.alertedIdsOf(id, now);
      const value = await this.mutate(
        now,
        async () => {
          if (scheduleChanged) await this.deps.occurrences.softDeleteFuturePending(id, 0, now);
          return this.persistReconciled(reminder, [], now, true);
        },
        affected,
      );
      return { ok: true, value };
    });
  }

  /**
   * Done: completes a one-time reminder, or just this occurrence of a repeat. Idempotent.
   * `actionKey` (a native alarm's Done, Android) makes it exactly-once like `snooze`: the key is
   * recorded in the same transaction, and a key already recorded is a `duplicate` no-op.
   */
  markDone(occId: string, opts: { actionKey?: string } = {}): Promise<DoneOutcome> {
    return this.serial(async () => {
      const now = this.deps.clock();
      const key = opts.actionKey;
      if (key !== undefined && (await this.appliedActions.has(key))) return 'duplicate';
      const target = await this.resolve(occId);
      if (!target || (target.occurrence.status !== 'pending' && target.occurrence.status !== 'missed')) {
        // Already settled (or unknown): record the key and reschedule so anything left is dismissed.
        if (key !== undefined) await this.mutate(now, () => this.appliedActions.record(key, now), [occId]);
        return 'ignored';
      }
      const { reminder, occurrence } = target;
      await this.mutate(
        now,
        async () => {
          await this.persistReconciled(reminder, [complete(occurrence, now)], now, false);
          if (key !== undefined) await this.appliedActions.record(key, now);
        },
        [occId, occurrence.id],
      );
      return 'done';
    });
  }

  /**
   * Snooze. `at` is when it was tapped, if earlier than now (a native alarm snooze drained later):
   * the re-ring is counted from then, matching the alarm native already rescheduled. `actionKey`
   * makes it exactly-once: the key is recorded in the same transaction as the snooze, and a key
   * already recorded is a `duplicate` no-op (an action retried after a crash or failure).
   */
  snooze(occId: string, opts: { at?: number; actionKey?: string } = {}): Promise<SnoozeOutcome> {
    return this.serial(async () => {
      const now = this.deps.clock();
      const key = opts.actionKey;
      if (key !== undefined && (await this.appliedActions.has(key))) return 'duplicate';
      const target = await this.resolve(occId);
      if (!target || target.reminder.status !== 'active' || target.occurrence.status !== 'pending') {
        if (key !== undefined) {
          // Native may have re-rung a settled occurrence: record the key and reschedule so it is silenced.
          await this.mutate(now, () => this.appliedActions.record(key, now), [occId]);
        }
        return 'ignored';
      }
      const { reminder, occurrence } = target;
      const snoozed = snooze(occurrence, reminder.snoozeMinutes, now, Math.min(opts.at ?? now, now));
      await this.mutate(now, async () => {
        await this.persistReconciled(reminder, [snoozed], now, false);
        if (key !== undefined) await this.appliedActions.record(key, now);
      });
      return 'snoozed';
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
      await this.mutate(now, () => this.persistReconciled(reminder, [skipOccurrence(occurrence, now)], now, false), [occId, occurrence.id]);
    });
  }

  /** Deletes the reminder (whole series) with a tombstone; its pending rows go too. */
  deleteReminder(id: string): Promise<void> {
    return this.serial(async () => {
      const existing = await this.deps.reminders.get(id);
      if (!existing) return;
      const now = this.deps.clock();
      const affected = await this.alertedIdsOf(id, now);
      await this.mutate(
        now,
        async () => {
          await this.deps.occurrences.softDeleteFuturePending(id, 0, now);
          await this.deps.reminders.softDelete(id, now);
        },
        affected,
      );
    });
  }

  /** Done for many occurrences at once (pending or missed ones; the rest are skipped). One write, one re-plan. */
  markDoneMany(occIds: readonly string[]): Promise<ReminderSnapshot> {
    return this.bulk(occIds, (t) => t.occurrence.status === 'pending' || t.occurrence.status === 'missed', (t, now) =>
      complete(t.occurrence, now),
    );
  }

  /** Snooze for many pending occurrences of active reminders, each by its reminder's own length. */
  snoozeMany(occIds: readonly string[]): Promise<ReminderSnapshot> {
    return this.bulk(
      occIds,
      (t) => t.reminder.status === 'active' && t.occurrence.status === 'pending',
      (t, now) => snooze(t.occurrence, t.reminder.snoozeMinutes, now),
    );
  }

  /**
   * Undo of a bulk Done or Snooze: writes back the snapshot rows, tombstones any pending row the
   * action created (the next repeat), then reconciles and re-plans.
   */
  restore(snapshot: ReminderSnapshot): Promise<void> {
    return this.serial(async () => {
      if (snapshot.reminders.length === 0) return;
      const now = this.deps.clock();
      const touched = snapshot.occurrences.map((o) => o.id);
      await this.mutate(
        now,
        async () => {
          for (const reminder of snapshot.reminders) {
            const before = snapshot.occurrences.filter((o) => o.reminderId === reminder.id);
            const keep = new Set(before.map((o) => o.id));
            const current = await this.deps.occurrences.listForReminder(reminder.id);
            const created = current
              .filter((o) => o.deletedAt === null && o.status === 'pending' && !keep.has(o.id))
              .map((o) => ({ ...o, deletedAt: now, updatedAt: now }));
            const back = before.map((o) => ({ ...o, updatedAt: now }));
            const restored = { ...reminder, updatedAt: now };
            await this.deps.reminders.upsert(restored);
            await this.persistReconciled(restored, [...created, ...back], now, false);
          }
        },
        touched,
      );
    });
  }

  /**
   * Deletes past entries from History: an open one is skipped first, then every row is tombstoned.
   * The reminders stay; a tombstone that is not pending is a settled slot, so it is never re-created.
   */
  deleteHistoryEntries(occIds: readonly string[]): Promise<void> {
    return this.serial(async () => {
      const now = this.deps.clock();
      const byReminder = new Map<string, Occurrence[]>();
      for (const id of new Set(occIds)) {
        const o = await this.deps.occurrences.get(id);
        if (!o || o.deletedAt !== null) continue;
        const gone: Occurrence = {
          ...o,
          status: o.status === 'pending' ? 'skipped' : o.status,
          deletedAt: now,
          updatedAt: now,
        };
        byReminder.set(o.reminderId, [...(byReminder.get(o.reminderId) ?? []), gone]);
      }
      if (byReminder.size === 0) return;
      await this.mutate(
        now,
        async () => {
          for (const [reminderId, rows] of byReminder) {
            const reminder = await this.deps.reminders.get(reminderId);
            if (reminder) await this.persistReconciled(reminder, rows, now, false);
            else await this.deps.occurrences.upsertMany(rows, { inTransaction: true });
          }
        },
        [...occIds],
      );
    });
  }

  /** `deleteReminder` for many reminders, in one transaction with one re-plan. */
  deleteReminders(ids: readonly string[]): Promise<void> {
    return this.serial(async () => {
      const now = this.deps.clock();
      const existing: string[] = [];
      const affected: string[] = [];
      for (const id of new Set(ids)) {
        if (!(await this.deps.reminders.get(id))) continue;
        existing.push(id);
        affected.push(...(await this.alertedIdsOf(id, now)));
      }
      if (existing.length === 0) return;
      await this.mutate(
        now,
        async () => {
          for (const id of existing) {
            await this.deps.occurrences.softDeleteFuturePending(id, 0, now);
            await this.deps.reminders.softDelete(id, now);
          }
        },
        affected,
      );
    });
  }

  /**
   * Ends a repeating series but keeps its next pending occurrence (snooze included): the reminder
   * becomes one-time at that occurrence's slot, so its alert stays and every later one is dropped.
   * With no pending occurrence the series is just stopped. History is kept.
   */
  stopRepeating(id: string): Promise<void> {
    return this.serial(async () => {
      const existing = await this.deps.reminders.get(id);
      if (!existing || existing.schedule.type !== 'repeat' || existing.status !== 'active') return;
      const now = this.deps.clock();
      const affected = await this.alertedIdsOf(id, now);
      const next = nextPendingBySlot(await this.deps.occurrences.listForReminder(id));
      await this.mutate(
        now,
        async () => {
          if (!next) {
            await this.deps.occurrences.softDeleteFuturePending(id, 0, now);
            await this.deps.reminders.upsert({ ...existing, status: 'stopped', updatedAt: now });
            return;
          }
          // The kept row's id is occurrenceId(id, scheduledAt): exactly the one-time reminder's own.
          await this.deps.occurrences.softDeleteFuturePending(id, next.scheduledAt, now);
          const once: Reminder = { ...existing, schedule: { type: 'once', dueAt: next.scheduledAt }, updatedAt: now };
          await this.persistReconciled(once, [], now, true);
        },
        affected,
      );
    });
  }

  /** Reconciles every active reminder, prunes old history and re-plans alerts. */
  refresh(): Promise<void> {
    return this.serial(async () => {
      const now = this.deps.clock();
      await this.mutate(now, async () => {
        // Rows from before zones were recorded (schema v3): assume the device has not moved since.
        const zone = currentTimeZone();
        if (zone !== null) await this.deps.occurrences.stampPlannedZone(zone, now);
        for (const r of await this.deps.reminders.listActive()) {
          const existing = await this.deps.occurrences.listForReminder(r.id);
          const { upserts, reminder } = reconcileReminder(r, existing, now);
          await this.deps.occurrences.upsertMany(upserts, { inTransaction: true });
          if (reminder !== r) await this.deps.reminders.upsert(reminder);
        }
        await this.deps.occurrences.pruneBefore(now - HISTORY_RETENTION_DAYS * DAY_MS);
        await this.appliedActions.pruneBefore(now - HISTORY_RETENTION_DAYS * DAY_MS);
      });
    });
  }

  /**
   * Merges rows pulled from the cloud (last write wins; applied rows are not queued for push), then
   * reconciles each touched active reminder — that output is a local change and is queued. Returns
   * the number of remote rows applied.
   */
  applyRemote(changes: Pick<PulledChanges, 'reminders' | 'occurrences'>): Promise<number> {
    return this.serial(async () => {
      if (changes.reminders.length === 0 && changes.occurrences.length === 0) return 0;
      const now = this.deps.clock();
      const touched = new Set([...changes.reminders.map((r) => r.id), ...changes.occurrences.map((o) => o.reminderId)]);
      const affected = new Set(changes.occurrences.map((o) => o.id));
      for (const id of touched) for (const a of await this.alertedIdsOf(id, now)) affected.add(a);
      return this.mutate(
        now,
        async () => {
          const { applied } = await this.sync.applyRemote(changes);
          if (applied === 0) return 0; // nothing changed here: no reconcile, re-plan or notify
          for (const id of touched) {
            const reminder = await this.deps.reminders.get(id);
            if (reminder && reminder.status === 'active') await this.persistReconciled(reminder, [], now, false);
          }
          return applied;
        },
        [...affected],
        // A pull that changes nothing (the overlap re-reads known docs) must not re-plan or wake sync listeners.
        (applied) => applied > 0,
      );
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
   * What the widget and the Lock Screen countdown plan from: every pending occurrence plus every settled one since
   * yesterday (done ones for today's count; all of them so projecting a repeat ahead sees the slots it already has).
   */
  loadWidgetItems(): Promise<HomeItem[]> {
    return this.serial(async () => {
      const now = this.deps.clock();
      const [reminders, pending, past] = await Promise.all([
        this.deps.reminders.listAll(),
        this.deps.occurrences.listPending(),
        this.deps.occurrences.listPast(startOfDay(now) - DAY_MS),
      ]);
      return join([...pending, ...past], reminders);
    });
  }

  /**
   * Non-pending live occurrences within the retention window whose history moment has arrived (done
   * early counts at once; skipped/missed future rows do not), plus every open one: History lists an open one as
   * missed once its time has passed (`isMissed`, checked against the clock each minute, so it needs no reload).
   */
  loadHistoryItems(): Promise<HomeItem[]> {
    return this.serial(async () => {
      const now = this.deps.clock();
      const [reminders, past, pending] = await Promise.all([
        this.deps.reminders.listAll(),
        this.deps.occurrences.listPast(now - HISTORY_RETENTION_DAYS * DAY_MS),
        this.deps.occurrences.listPending(),
      ]);
      const settled = past.filter((o) => isInHistoryWindow(o, now));
      return join([...pending, ...settled], reminders);
    });
  }

  /** Live (non-tombstoned) occurrences of one reminder, oldest first. */
  loadReminderOccurrences(id: string): Promise<Occurrence[]> {
    return this.serial(async () => (await this.deps.occurrences.listForReminder(id)).filter((o) => o.deletedAt === null));
  }

  get(id: string): Promise<Reminder | null> {
    return this.serial(() => this.deps.reminders.get(id));
  }

  /** Non-deleted reminders made from the note, newest first, each with its state. */
  loadNoteReminders(noteId: string): Promise<NoteReminder[]> {
    return this.serial(async () => {
      const list = await this.deps.reminders.listByNote(noteId);
      const out: NoteReminder[] = [];
      for (const reminder of list) {
        const live = (await this.deps.occurrences.listForReminder(reminder.id)).filter((o) => o.deletedAt === null);
        out.push({ reminder, state: noteReminderState(reminder, live) });
      }
      return out;
    });
  }

  /**
   * A deleted note's reminders lose their link; nothing else about them changes. Local only (no
   * push, no re-plan), and in the serial queue because it briefly sets the global applying_remote flag.
   */
  unlinkNote(noteId: string): Promise<void> {
    return this.serial(async () => {
      let changed = 0;
      await this.deps.db.withTransactionAsync(async () => {
        changed = await this.deps.reminders.clearNoteLink(noteId);
      });
      if (changed > 0) notifyChanged();
    });
  }

  /** Ids of notes with an upcoming reminder (active, with a pending occurrence). */
  loadNoteIdsWithUpcoming(): Promise<Set<string>> {
    return this.serial(async () => new Set(await this.deps.reminders.noteIdsWithUpcoming()));
  }

  /** Reminders ever created here (deleted ones included, so deleting never lowers it). */
  countCreated(): Promise<number> {
    return this.serial(() => this.deps.reminders.countAll());
  }

  /**
   * Runs `op` in turn with the service's operations (no transaction, reschedule or notify), so a
   * caller's reads never see a write still in progress. Never put network calls in `op`.
   */
  exclusive<T>(op: () => Promise<T>): Promise<T> {
    return this.serial(op);
  }

  /**
   * Runs `op` after every previously queued op settles (NoteService's writes included: they share the connection's
   * queue); a failure never blocks the queue.
   */
  /**
   * One bulk Done/Snooze: resolves each id in turn (so two ids of one reminder see each other's
   * writes), snapshots each touched reminder before its first write, and runs one transaction.
   */
  private bulk(
    occIds: readonly string[],
    applies: (t: { reminder: Reminder; occurrence: Occurrence }) => boolean,
    change: (t: { reminder: Reminder; occurrence: Occurrence }, now: number) => Occurrence,
  ): Promise<ReminderSnapshot> {
    return this.serial(async () => {
      const now = this.deps.clock();
      const snapshot: ReminderSnapshot = { reminders: [], occurrences: [] };
      const seen = new Set<string>();
      const touched: string[] = [];
      await this.mutate(
        now,
        async () => {
          for (const id of new Set(occIds)) {
            const target = await this.resolve(id);
            if (!target || !applies(target)) continue;
            if (!seen.has(target.reminder.id)) {
              seen.add(target.reminder.id);
              snapshot.reminders.push(target.reminder);
              snapshot.occurrences.push(...(await this.deps.occurrences.listForReminder(target.reminder.id)));
            }
            touched.push(id, target.occurrence.id);
            await this.persistReconciled(target.reminder, [change(target, now)], now, false);
          }
        },
        touched,
        () => seen.size > 0,
      );
      return snapshot;
    });
  }

  private serial<T>(op: () => Promise<T>): Promise<T> {
    return this.queue.run(op);
  }

  /**
   * Finds the occurrence for `reminderId@scheduledAt`, materializing a fresh pending one when it
   * does not exist yet (or only as a pending tombstone) and the time is on the reminder's schedule. An id
   * planned in another time zone (a lookahead alarm, or a row reconcile has since moved) resolves to
   * its local slot: the live row standing for that slot, or a fresh one at the slot.
   */
  private async resolve(occId: string): Promise<{ reminder: Reminder; occurrence: Occurrence } | null> {
    const parsed = parseOccurrenceId(occId);
    if (!parsed) return null;
    const { reminderId, scheduledAt } = parsed;

    const reminder = await this.deps.reminders.get(reminderId);
    if (!reminder) return null;
    const stored = await this.deps.occurrences.get(occId);
    if (stored && stored.deletedAt === null) return { reminder, occurrence: stored };
    // An entry deleted from History stays deleted: a stale notification's action can't revive it.
    if (stored && stored.status !== 'pending') return null;
    if (reminder.status !== 'active') return null;

    const { schedule } = reminder;
    const zone = currentTimeZone();
    const rows = await this.deps.occurrences.listForReminder(reminderId);
    let slot: number | undefined = isOnSchedule(schedule, scheduledAt) ? scheduledAt : undefined;
    if (slot === undefined) {
      // Only an id planned in another time zone is remapped: its zone is the moved row's (tombstone),
      // or another zone recorded on rows planned since the reminder's last change — on or after the
      // schedule's start, and live or moved since (an edit's own tombstones have deletedAt equal to
      // its updatedAt). An off-schedule id of an earlier rule stays ignored.
      const startsAt = schedule.type === 'repeat' ? schedule.startsAt : schedule.dueAt;
      const candidates = (stored ? [stored] : rows).filter(
        (o) =>
          o.scheduledAt >= startsAt &&
          (o.deletedAt === null || o.deletedAt > reminder.updatedAt) &&
          o.plannedTz !== null &&
          o.plannedTz !== zone,
      );
      const zones = [...new Set(candidates.map((o) => o.plannedTz))];
      for (const tz of zones) {
        slot = localSlotOf(schedule, scheduledAt, tz, zone);
        if (slot !== undefined) break;
      }
      if (slot === undefined) return null;
    }
    const slotOf = (o: Occurrence) => localSlotOf(schedule, o.scheduledAt, o.plannedTz, zone) ?? o.scheduledAt;
    // A slot deleted from History stays deleted, whichever zone the id was planned in.
    if (rows.some((o) => o.deletedAt !== null && o.status !== 'pending' && slotOf(o) === slot)) return null;
    const standing = rows.find((o) => o.deletedAt === null && slotOf(o) === slot);
    if (standing) return { reminder, occurrence: standing };
    return {
      reminder,
      occurrence: {
        id: occurrenceId(reminderId, slot),
        reminderId,
        scheduledAt: slot,
        fireAt: slot,
        status: 'pending',
        snoozeCount: 0,
        completedAt: null,
        updatedAt: this.deps.clock(),
        deletedAt: null,
        plannedTz: zone,
      },
    };
  }

  /**
   * Occurrences of a reminder whose alert may be out, read before a write that may settle them:
   * pending rows, plus planned lookahead slots already due (a ringing alarm with no row yet). Future
   * slots without a row need nothing: the next sync drops them.
   */
  private async alertedIdsOf(reminderId: string, now: number): Promise<string[]> {
    const rows = await this.deps.occurrences.listForReminder(reminderId);
    const ids = new Set(rows.filter((o) => o.deletedAt === null && o.status === 'pending').map((o) => o.id));
    for (const a of this.lastPlan) if (a.reminderId === reminderId && a.fireAt <= now) ids.add(a.id);
    return [...ids];
  }

  /**
   * Runs `write` in one transaction, then re-plans alerts — always when the write fails, so native
   * alerts never drift from the database, and on success only when `changed(out)`. Listeners are
   * notified only on success when `changed(out)`.
   * `touched`: occurrences this write may settle; the settled ones are dismissed (banner and a
   * scheduled or ringing alarm) even when no banner is presented.
   */
  private async mutate<T>(
    now: number,
    write: () => Promise<T>,
    touched: readonly string[] = [],
    changed: (out: T) => boolean = () => true,
  ): Promise<T> {
    let out!: T;
    let committed = false;
    try {
      await this.deps.db.withTransactionAsync(async () => {
        out = await write();
      });
      committed = true;
    } finally {
      if (!committed || changed(out)) await this.reschedule(now, touched);
    }
    if (changed(out)) notifyChanged();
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
   * with the re-ring still ahead (which presents a new banner), or it has no row and is no longer on
   * the schedule (a lookahead slot an edit moved away, possibly ringing). Anything unknown — a
   * malformed id, an unknown reminder, or no row for a slot still on the schedule (a lookahead slot
   * that rang before reconcile) — is kept.
   */
  private async isSettled(id: string, now: number): Promise<boolean> {
    const parsed = parseOccurrenceId(id);
    if (!parsed) return false;
    const reminder = await this.deps.reminders.getIncludingDeleted(parsed.reminderId);
    if (!reminder) return false;
    if (reminder.deletedAt !== null || reminder.status !== 'active') return true;
    const o = await this.deps.occurrences.get(id);
    if (!o) return !isOnSchedule(reminder.schedule, parsed.scheduledAt);
    if (o.deletedAt !== null || o.status !== 'pending') return true;
    return o.snoozeCount > 0 && o.fireAt > now;
  }

  /** Native/IO boundary: failures are reported, never thrown — the next refresh re-plans. */
  private async reschedule(now: number, touched: readonly string[] = []): Promise<void> {
    try {
      // Future settled rows (done/skipped ahead of time) keep lookahead from re-planning their slot.
      const [active, pending, settledAhead] = await Promise.all([
        this.deps.reminders.listActive(),
        this.deps.occurrences.listPending(),
        this.deps.occurrences.listPast(now),
      ]);
      const items = join([...pending, ...settledAhead], active);
      const plan = buildAlertPlan(items, active, now, this.deps.scheduler.isAlarmSupported());
      this.lastPlan = plan;
      // Done/Snooze/Skip/Delete/Stop/Edit from the app clears the banner too (spec 7.2), and stops
      // the occurrence's alarm, even one ringing now (the scheduler never stops one still planned).
      const dismiss = new Set<string>();
      const candidates = new Set([...(await this.deps.scheduler.presentedOccurrenceIds()), ...touched]);
      for (const id of candidates) {
        if (await this.isSettled(id, now)) dismiss.add(id);
      }
      await this.deps.scheduler.apply(plan, dismiss);
    } catch (e) {
      telemetry.captureException(e, { op: 'alerts.reschedule' });
    }
  }
}
