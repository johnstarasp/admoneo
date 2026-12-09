import type { Db } from '@/data/db/types';
import type { Reminder } from '@/domain/types';

/** Inserts a reminder into a pre-v5 schema (no `note_id` column), as the app wrote it then. */
export const insertLegacyReminder = async (db: Db, r: Reminder): Promise<void> => {
  await db.runAsync(
    `INSERT INTO reminders (id, title, note, alert_mode, schedule_json, snooze_minutes, status, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    r.id,
    r.title,
    r.note,
    r.alertMode,
    JSON.stringify(r.schedule),
    r.snoozeMinutes,
    r.status,
    r.createdAt,
    r.updatedAt,
    r.deletedAt,
  );
};
