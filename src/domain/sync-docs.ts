import type {
  AlertMode,
  Occurrence,
  OccurrenceStatus,
  Recurrence,
  Reminder,
  ReminderStatus,
  Schedule,
  SnoozeMinutes,
  TimeOfDay,
  Weekday,
} from './types';

export const SYNC_DOC_VERSION = 1;

const MAX_TITLE = 200;
const MAX_NOTE = 1000;

export type ReminderDoc = {
  v: number;
  title: string;
  note: string | null;
  alertMode: AlertMode;
  schedule: Schedule;
  snoozeMinutes: SnoozeMinutes;
  status: ReminderStatus;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  /** The note the reminder was made from; null when none (an explicit unlink). Absent in docs from app 0.2.0 and older. */
  noteId: string | null;
};

/**
 * A reminder read from the cloud. `noteId` is undefined when the doc predates the field (an older app wrote it): the
 * local link is then kept. An explicit null clears it.
 */
export type RemoteReminder = Omit<Reminder, 'noteId'> & { noteId: string | null | undefined };

/** The longest note id a reminder doc may link to. */
const MAX_NOTE_ID = 64;

export type OccurrenceDoc = {
  v: number;
  reminderId: string;
  scheduledAt: number;
  fireAt: number;
  status: OccurrenceStatus;
  snoozeCount: number;
  completedAt: number | null;
  updatedAt: number;
  deletedAt: number | null;
  plannedTz: string | null;
};

export function toReminderDoc(r: Reminder): ReminderDoc {
  return {
    v: SYNC_DOC_VERSION,
    title: r.title,
    note: r.note,
    alertMode: r.alertMode,
    schedule: r.schedule,
    snoozeMinutes: r.snoozeMinutes,
    status: r.status,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    deletedAt: r.deletedAt,
    noteId: r.noteId,
  };
}

export function toOccurrenceDoc(o: Occurrence): OccurrenceDoc {
  return {
    v: SYNC_DOC_VERSION,
    reminderId: o.reminderId,
    scheduledAt: o.scheduledAt,
    fireAt: o.fireAt,
    status: o.status,
    snoozeCount: o.snoozeCount,
    completedAt: o.completedAt,
    updatedAt: o.updatedAt,
    deletedAt: o.deletedAt,
    plannedTz: o.plannedTz,
  };
}

type Obj = Record<string, unknown>;

const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isInt = (x: unknown, min: number, max: number): x is number =>
  isNum(x) && Number.isInteger(x) && x >= min && x <= max;
const isNumOrNull = (x: unknown): x is number | null => x === null || isNum(x);

const ALERT_MODES: readonly string[] = ['alarm', 'notification', 'both'];
const SNOOZES: readonly number[] = [5, 10, 15, 30];
const REMINDER_STATUSES: readonly string[] = ['active', 'completed', 'stopped'];
const OCCURRENCE_STATUSES: readonly string[] = ['pending', 'done', 'missed', 'skipped'];

function parseTime(x: unknown): TimeOfDay | null {
  if (!isObj(x) || !isInt(x.hour, 0, 23) || !isInt(x.minute, 0, 59)) return null;
  return { hour: x.hour, minute: x.minute };
}

function parseRecurrence(x: unknown): Recurrence | null {
  if (!isObj(x)) return null;
  const time = parseTime(x.time);
  if (!time) return null;
  switch (x.kind) {
    case 'daily':
      return { kind: 'daily', time };
    case 'weekdays':
      return { kind: 'weekdays', time };
    case 'weekly': {
      const days = x.days;
      if (!Array.isArray(days) || days.length === 0) return null;
      if (!days.every((d) => isInt(d, 0, 6))) return null;
      return { kind: 'weekly', days: days as Weekday[], time };
    }
    case 'monthly':
      return isInt(x.dayOfMonth, 1, 31) ? { kind: 'monthly', dayOfMonth: x.dayOfMonth, time } : null;
    case 'everyNDays':
      return isInt(x.interval, 2, 30) ? { kind: 'everyNDays', interval: x.interval, time } : null;
    default:
      return null;
  }
}

function parseSchedule(x: unknown): Schedule | null {
  if (!isObj(x)) return null;
  if (x.type === 'once') return isNum(x.dueAt) ? { type: 'once', dueAt: x.dueAt } : null;
  if (x.type === 'repeat') {
    const rule = parseRecurrence(x.rule);
    return rule && isNum(x.startsAt) ? { type: 'repeat', rule, startsAt: x.startsAt } : null;
  }
  return null;
}

function supportedVersion(v: unknown): boolean {
  return isInt(v, 1, SYNC_DOC_VERSION);
}

/** Null for anything that is not a well-formed, supported reminder document. */
export function fromReminderDoc(id: string, d: unknown): RemoteReminder | null {
  if (!isObj(d) || !supportedVersion(d.v)) return null;
  const { title, note, alertMode, snoozeMinutes, status } = d;
  if (typeof title !== 'string' || title.trim() === '' || title.length > MAX_TITLE) return null;
  if (note !== null && (typeof note !== 'string' || note.length > MAX_NOTE)) return null;
  if (typeof alertMode !== 'string' || !ALERT_MODES.includes(alertMode)) return null;
  if (typeof snoozeMinutes !== 'number' || !SNOOZES.includes(snoozeMinutes)) return null;
  if (typeof status !== 'string' || !REMINDER_STATUSES.includes(status)) return null;
  const schedule = parseSchedule(d.schedule);
  if (!schedule) return null;
  if (!isNum(d.createdAt) || !isNum(d.updatedAt) || !isNumOrNull(d.deletedAt)) return null;
  const noteId = 'noteId' in d ? d.noteId : undefined;
  if (noteId !== undefined && noteId !== null && (typeof noteId !== 'string' || noteId === '' || noteId.length > MAX_NOTE_ID)) {
    return null;
  }
  return {
    id,
    title,
    note,
    alertMode: alertMode as AlertMode,
    schedule,
    snoozeMinutes: snoozeMinutes as SnoozeMinutes,
    status: status as ReminderStatus,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    deletedAt: d.deletedAt,
    noteId,
  };
}

/** Null for anything that is not a well-formed, supported occurrence document. */
export function fromOccurrenceDoc(id: string, d: unknown): Occurrence | null {
  if (!isObj(d) || !supportedVersion(d.v)) return null;
  const { reminderId, status, plannedTz } = d;
  if (typeof reminderId !== 'string' || reminderId === '') return null;
  if (typeof status !== 'string' || !OCCURRENCE_STATUSES.includes(status)) return null;
  if (plannedTz !== null && typeof plannedTz !== 'string') return null;
  if (!isNum(d.scheduledAt) || !isNum(d.fireAt) || !isNum(d.updatedAt)) return null;
  if (!isInt(d.snoozeCount, 0, Number.MAX_SAFE_INTEGER)) return null;
  if (!isNumOrNull(d.completedAt) || !isNumOrNull(d.deletedAt)) return null;
  return {
    id,
    reminderId,
    scheduledAt: d.scheduledAt,
    fireAt: d.fireAt,
    status: status as OccurrenceStatus,
    snoozeCount: d.snoozeCount,
    completedAt: d.completedAt,
    updatedAt: d.updatedAt,
    deletedAt: d.deletedAt,
    plannedTz,
  };
}

/** Last-write-wins: the remote row replaces the local one when local is missing or strictly older. */
export function remoteWins(localUpdatedAt: number | null, remoteUpdatedAt: number): boolean {
  return localUpdatedAt === null || remoteUpdatedAt > localUpdatedAt;
}

const STATUS_RANK: Record<OccurrenceStatus, number> = { pending: 0, missed: 1, done: 2, skipped: 2 };

/**
 * Total order of two versions of one occurrence (> 0: `a` wins). Progress beats recency: a settled
 * (done/skipped) row beats a missed one, which beats a pending one, and a more-snoozed pending row
 * beats a less-snoozed one, whatever their updatedAt — so a pristine row another device planned
 * later never undoes what the user did. Only then does the later updatedAt win. 0 is a tie.
 */
export function compareOccurrenceVersions(a: Occurrence, b: Occurrence): number {
  return (
    STATUS_RANK[a.status] - STATUS_RANK[b.status] || a.snoozeCount - b.snoozeCount || a.updatedAt - b.updatedAt
  );
}
