export type AlertMode = 'alarm' | 'notification' | 'both';
export type SnoozeMinutes = 5 | 10 | 15 | 30;
export type TimeOfDay = { hour: number; minute: number };
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday
export type Recurrence =
  | { kind: 'daily'; time: TimeOfDay }
  | { kind: 'weekdays'; time: TimeOfDay } // Mon–Fri
  | { kind: 'weekly'; days: Weekday[]; time: TimeOfDay } // ≥1 day
  | { kind: 'monthly'; dayOfMonth: number; time: TimeOfDay } // 1–31, clamps to month end
  | { kind: 'everyNDays'; interval: number; time: TimeOfDay }; // "Custom days": 2–30
export type Schedule =
  | { type: 'once'; dueAt: number }
  | { type: 'repeat'; rule: Recurrence; startsAt: number };
export type ReminderStatus = 'active' | 'completed' | 'stopped';
export type Reminder = {
  id: string;
  title: string;
  note: string | null;
  alertMode: AlertMode;
  schedule: Schedule;
  snoozeMinutes: SnoozeMinutes;
  status: ReminderStatus;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  /** The note this reminder was made from (null: none, or the note was deleted). Local only until plan 10. */
  noteId: string | null;
};
export type OccurrenceStatus = 'pending' | 'done' | 'missed' | 'skipped';
export type Occurrence = {
  id: string;
  reminderId: string;
  scheduledAt: number;
  fireAt: number;
  status: OccurrenceStatus;
  snoozeCount: number;
  completedAt: number | null;
  updatedAt: number;
  deletedAt: number | null;
  /**
   * IANA time zone the row was planned in (null: planned before zones were recorded, treated as
   * planned in the current zone). A repeat row from another zone stands for its local slot there.
   */
  plannedTz: string | null;
};
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
