import { DEFAULT_CATEGORIES } from '@/domain/notes-constants';
import { telemetry } from '@/services/telemetry';

import type { Db } from './types';

export const DB_NAME = 'reminders.db';
const LATEST_VERSION = 6;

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

/**
 * Sync outbox: ids of rows changed locally and not yet pushed. A re-edited row is re-queued with a
 * new seq (delete + insert: an INSERT OR REPLACE inside a trigger takes the outer statement's
 * conflict mode, which aborts under the repositories' ON CONFLICT upserts). While `applying_remote` is 1, writes from the remote are not queued.
 * No DELETE trigger: local pruning of old history is never pushed.
 */
const V4 = `
CREATE TABLE IF NOT EXISTS sync_outbox (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK(kind IN ('reminder','occurrence')),
  id TEXT NOT NULL,
  UNIQUE(kind, id)
);
CREATE TABLE IF NOT EXISTS sync_flags (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  applying_remote INTEGER NOT NULL
);
INSERT OR IGNORE INTO sync_flags (id, applying_remote) VALUES (1, 0);
CREATE TRIGGER IF NOT EXISTS reminders_outbox_ins AFTER INSERT ON reminders
WHEN (SELECT applying_remote FROM sync_flags WHERE id = 1) = 0
BEGIN
  DELETE FROM sync_outbox WHERE kind = 'reminder' AND id = NEW.id;
  INSERT INTO sync_outbox (kind, id) VALUES ('reminder', NEW.id);
END;
CREATE TRIGGER IF NOT EXISTS reminders_outbox_upd AFTER UPDATE ON reminders
WHEN (SELECT applying_remote FROM sync_flags WHERE id = 1) = 0
BEGIN
  DELETE FROM sync_outbox WHERE kind = 'reminder' AND id = NEW.id;
  INSERT INTO sync_outbox (kind, id) VALUES ('reminder', NEW.id);
END;
CREATE TRIGGER IF NOT EXISTS occurrences_outbox_ins AFTER INSERT ON occurrences
WHEN (SELECT applying_remote FROM sync_flags WHERE id = 1) = 0
BEGIN
  DELETE FROM sync_outbox WHERE kind = 'occurrence' AND id = NEW.id;
  INSERT INTO sync_outbox (kind, id) VALUES ('occurrence', NEW.id);
END;
CREATE TRIGGER IF NOT EXISTS occurrences_outbox_upd AFTER UPDATE ON occurrences
WHEN (SELECT applying_remote FROM sync_flags WHERE id = 1) = 0
BEGIN
  DELETE FROM sync_outbox WHERE kind = 'occurrence' AND id = NEW.id;
  INSERT INTO sync_outbox (kind, id) VALUES ('occurrence', NEW.id);
END;
`;

/** Notes and their categories, plus the reminder-to-note link. Synced from v6 on (outbox kinds and triggers). */
const V5 = `
CREATE TABLE note_categories (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT,
  default_key TEXT,
  color TEXT NOT NULL,
  icon TEXT NOT NULL,
  position REAL NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE TABLE notes (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('text','checklist')),
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  items_json TEXT NOT NULL DEFAULT '[]',
  category_id TEXT,
  pinned INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0,
  position REAL NOT NULL,
  pinned_position REAL,
  search_text TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX notes_list ON notes(deleted_at, archived, position);
CREATE INDEX notes_created ON notes(deleted_at, archived, created_at);
CREATE INDEX notes_category ON notes(category_id);
ALTER TABLE reminders ADD COLUMN note_id TEXT;
`;

/** An AFTER INSERT/UPDATE trigger that queues a row of `table` as `kind`, unless the change came from the remote. */
const outboxTrigger = (name: string, event: 'INSERT' | 'UPDATE', table: string, kind: string) => `
CREATE TRIGGER ${name} AFTER ${event} ON ${table}
WHEN (SELECT applying_remote FROM sync_flags WHERE id = 1) = 0
BEGIN
  DELETE FROM sync_outbox WHERE kind = '${kind}' AND id = NEW.id;
  INSERT INTO sync_outbox (kind, id) VALUES ('${kind}', NEW.id);
END;`;

/** Defaults still exactly as seeded go back to clock 0: any version of them in the backup wins (spec 2026-12-10 §5.3). */
const resetPristineDefaults = DEFAULT_CATEGORIES.map(
  (d, i) => `
UPDATE note_categories SET updated_at = 0
  WHERE id = '${d.id}' AND name IS NULL AND default_key = '${d.key}' AND color = '${d.color}' AND icon = '${d.icon}' AND deleted_at IS NULL;
UPDATE note_categories SET position_updated_at = 0 WHERE id = '${d.id}' AND position = ${i + 1} AND deleted_at IS NULL;`,
).join('');

/**
 * Notes sync (spec 2026-12-10-notes-sync). The outbox is rebuilt to accept `note` and `category` (a CHECK constraint
 * can't be altered): its triggers are dropped first, because renaming a table that other triggers name fails. Pending
 * entries keep their seq. Notes get order and pin clocks, categories an order clock, all starting at the content clock.
 * Every note, category and linked reminder (the link is now in the doc) is queued once.
 */
const V6 = `
DROP TRIGGER IF EXISTS reminders_outbox_ins;
DROP TRIGGER IF EXISTS reminders_outbox_upd;
DROP TRIGGER IF EXISTS occurrences_outbox_ins;
DROP TRIGGER IF EXISTS occurrences_outbox_upd;
CREATE TABLE sync_outbox_v6 (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK(kind IN ('reminder','occurrence','note','category')),
  id TEXT NOT NULL,
  UNIQUE(kind, id)
);
INSERT INTO sync_outbox_v6 (seq, kind, id) SELECT seq, kind, id FROM sync_outbox;
DROP TABLE sync_outbox;
ALTER TABLE sync_outbox_v6 RENAME TO sync_outbox;
ALTER TABLE notes ADD COLUMN position_updated_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE notes ADD COLUMN pin_updated_at INTEGER NOT NULL DEFAULT 0;
UPDATE notes SET position_updated_at = updated_at, pin_updated_at = updated_at;
ALTER TABLE note_categories ADD COLUMN position_updated_at INTEGER NOT NULL DEFAULT 0;
UPDATE note_categories SET position_updated_at = updated_at;
${resetPristineDefaults}
${outboxTrigger('reminders_outbox_ins', 'INSERT', 'reminders', 'reminder')}
${outboxTrigger('reminders_outbox_upd', 'UPDATE', 'reminders', 'reminder')}
${outboxTrigger('occurrences_outbox_ins', 'INSERT', 'occurrences', 'occurrence')}
${outboxTrigger('occurrences_outbox_upd', 'UPDATE', 'occurrences', 'occurrence')}
${outboxTrigger('notes_outbox_ins', 'INSERT', 'notes', 'note')}
${outboxTrigger('notes_outbox_upd', 'UPDATE', 'notes', 'note')}
${outboxTrigger('categories_outbox_ins', 'INSERT', 'note_categories', 'category')}
${outboxTrigger('categories_outbox_upd', 'UPDATE', 'note_categories', 'category')}
INSERT OR IGNORE INTO sync_outbox (kind, id) SELECT 'note', id FROM notes;
INSERT OR IGNORE INTO sync_outbox (kind, id) SELECT 'category', id FROM note_categories;
INSERT OR IGNORE INTO sync_outbox (kind, id) SELECT 'reminder', id FROM reminders WHERE note_id IS NOT NULL;
`;

const VERSIONS = [V1, V2, V3, V4, V5, V6];

/** Brings the database to the latest schema using PRAGMA user_version. Usable as SQLiteProvider's onInit. */
export async function migrate(db: Db): Promise<void> {
  await migrateTo(db, LATEST_VERSION);
}

/** Migrates up to `target` (at most the latest). Tests use it to build an older schema. */
export async function migrateTo(db: Db, requested: number): Promise<void> {
  const target = Math.min(requested, LATEST_VERSION);
  try {
    await db.execAsync('PRAGMA journal_mode = WAL');
    const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    const current = row?.user_version ?? 0;
    if (current >= target) return;
    await db.withTransactionAsync(async () => {
      for (let v = current; v < target; v++) await db.execAsync(VERSIONS[v]);
      await db.execAsync(`PRAGMA user_version = ${target}`);
    });
  } catch (e) {
    telemetry.captureException(e, { op: 'db.migrate' });
    throw e;
  }
}
