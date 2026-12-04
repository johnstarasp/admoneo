import { telemetry } from '@/services/telemetry';

import type { Db } from './types';

export const DB_NAME = 'reminders.db';
const LATEST_VERSION = 3;

const V1 = `
CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  note TEXT,
  alert_mode TEXT NOT NULL,
  schedule_json TEXT NOT NULL,
  snooze_minutes INTEGER NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE TABLE IF NOT EXISTS occurrences (
  id TEXT PRIMARY KEY NOT NULL,
  reminder_id TEXT NOT NULL,
  scheduled_at INTEGER NOT NULL,
  fire_at INTEGER NOT NULL,
  status TEXT NOT NULL,
  snooze_count INTEGER NOT NULL,
  completed_at INTEGER,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_occurrences_reminder ON occurrences(reminder_id);
CREATE INDEX IF NOT EXISTS idx_occurrences_status_fire ON occurrences(status, fire_at);
`;

/** Keys of native alarm actions already applied, written in the same transaction as their effect. */
const V2 = `
CREATE TABLE IF NOT EXISTS applied_actions (
  key TEXT PRIMARY KEY NOT NULL,
  applied_at INTEGER NOT NULL
);
`;

/** The IANA time zone each occurrence was planned in (NULL for rows planned before v3). */
const V3 = `
ALTER TABLE occurrences ADD COLUMN planned_tz TEXT;
`;

/** Brings the database to the latest schema using PRAGMA user_version. Usable as SQLiteProvider's onInit. */
export async function migrate(db: Db): Promise<void> {
  try {
    await db.execAsync('PRAGMA journal_mode = WAL');
    const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    const current = row?.user_version ?? 0;
    if (current >= LATEST_VERSION) return;
    await db.withTransactionAsync(async () => {
      if (current < 1) await db.execAsync(V1);
      if (current < 2) await db.execAsync(V2);
      if (current < 3) await db.execAsync(V3);
      await db.execAsync(`PRAGMA user_version = ${LATEST_VERSION}`);
    });
  } catch (e) {
    telemetry.captureException(e, { op: 'db.migrate' });
    throw e;
  }
}
