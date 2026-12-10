import type { AlertMode, Reminder, ReminderStatus, Schedule, SnoozeMinutes } from '@/domain/types';

import type { Db } from './db/types';

type Row = {
  id: string;
  title: string;
  note: string | null;
  alert_mode: string;
  schedule_json: string;
  snooze_minutes: number;
  status: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  note_id: string | null;
};

function fromRow(r: Row): Reminder {
  return {
    id: r.id,
    title: r.title,
    note: r.note,
    alertMode: r.alert_mode as AlertMode,
    schedule: JSON.parse(r.schedule_json) as Schedule,
    snoozeMinutes: r.snooze_minutes as SnoozeMinutes,
    status: r.status as ReminderStatus,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    deletedAt: r.deleted_at,
    noteId: r.note_id,
  };
}

export class ReminderRepository {
  constructor(private readonly db: Db) {}

  async listActive(): Promise<Reminder[]> {
    const rows = await this.db.getAllAsync<Row>(
      `SELECT * FROM reminders WHERE deleted_at IS NULL AND status = 'active' ORDER BY created_at, id`,
    );
    return rows.map(fromRow);
  }

  /** Non-deleted reminders of any status. */
  async listAll(): Promise<Reminder[]> {
    const rows = await this.db.getAllAsync<Row>(
      `SELECT * FROM reminders WHERE deleted_at IS NULL ORDER BY created_at, id`,
    );
    return rows.map(fromRow);
  }

  async get(id: string): Promise<Reminder | null> {
    const row = await this.db.getFirstAsync<Row>(
      'SELECT * FROM reminders WHERE id = ? AND deleted_at IS NULL',
      id,
    );
    return row ? fromRow(row) : null;
  }

  /** Every reminder ever stored, tombstones included. */
  async countAll(): Promise<number> {
    const row = await this.db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM reminders');
    return row?.n ?? 0;
  }

  /** Like `get`, but also returns a tombstoned (deleted) reminder. */
  async getIncludingDeleted(id: string): Promise<Reminder | null> {
    const row = await this.db.getFirstAsync<Row>('SELECT * FROM reminders WHERE id = ?', id);
    return row ? fromRow(row) : null;
  }

  /** Writes the row as given, the note link included: local edits carry the stored link, and a remote null unlinks. */
  async upsert(r: Reminder): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO reminders (id, title, note, alert_mode, schedule_json, snooze_minutes, status, created_at, updated_at, deleted_at, note_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title, note = excluded.note, alert_mode = excluded.alert_mode,
         schedule_json = excluded.schedule_json, snooze_minutes = excluded.snooze_minutes,
         status = excluded.status, created_at = excluded.created_at,
         updated_at = excluded.updated_at, deleted_at = excluded.deleted_at,
         note_id = excluded.note_id`,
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
      r.noteId,
    );
  }

  /**
   * Unlinks every reminder (tombstones included) from a deleted note, as a local-only change:
   * `updated_at` is kept and nothing is queued for push (a push could overwrite a newer edit from
   * another device). Every device unlinks on its own when it learns of the deletion; the next real
   * edit of the reminder pushes the null. The flag is global: call this only
   * from ReminderService's serial queue, inside a transaction. Returns the number of rows unlinked.
   */
  async clearNoteLink(noteId: string): Promise<number> {
    await this.db.runAsync('UPDATE sync_flags SET applying_remote = 1 WHERE id = 1');
    try {
      const { changes } = await this.db.runAsync('UPDATE reminders SET note_id = NULL WHERE note_id = ?', noteId);
      return changes;
    } finally {
      await this.db.runAsync('UPDATE sync_flags SET applying_remote = 0 WHERE id = 1');
    }
  }

  /** Non-deleted reminders made from the note, any status. */
  async listByNote(noteId: string): Promise<Reminder[]> {
    const rows = await this.db.getAllAsync<Row>(
      'SELECT * FROM reminders WHERE note_id = ? AND deleted_at IS NULL ORDER BY created_at DESC, id',
      noteId,
    );
    return rows.map(fromRow);
  }

  /** Ids of notes with an active, non-deleted reminder that has a live pending occurrence. */
  async noteIdsWithUpcoming(): Promise<string[]> {
    const rows = await this.db.getAllAsync<{ note_id: string }>(
      `SELECT DISTINCT r.note_id FROM reminders r
       WHERE r.note_id IS NOT NULL AND r.deleted_at IS NULL AND r.status = 'active'
         AND EXISTS (SELECT 1 FROM occurrences o
                     WHERE o.reminder_id = r.id AND o.status = 'pending' AND o.deleted_at IS NULL)
       ORDER BY r.note_id`,
    );
    return rows.map((r) => r.note_id);
  }

  async softDelete(id: string, now: number): Promise<void> {
    await this.db.runAsync(
      'UPDATE reminders SET deleted_at = ?, updated_at = ? WHERE id = ?',
      now,
      now,
      id,
    );
  }
}
