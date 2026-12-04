import type { Occurrence, OccurrenceStatus } from '@/domain/types';

import type { Db } from './db/types';

type Row = {
  id: string;
  reminder_id: string;
  scheduled_at: number;
  fire_at: number;
  status: string;
  snooze_count: number;
  completed_at: number | null;
  updated_at: number;
  deleted_at: number | null;
  planned_tz: string | null;
};

function fromRow(r: Row): Occurrence {
  return {
    id: r.id,
    reminderId: r.reminder_id,
    scheduledAt: r.scheduled_at,
    fireAt: r.fire_at,
    status: r.status as OccurrenceStatus,
    snoozeCount: r.snooze_count,
    completedAt: r.completed_at,
    updatedAt: r.updated_at,
    deletedAt: r.deleted_at,
    plannedTz: r.planned_tz,
  };
}

export class OccurrenceRepository {
  constructor(private readonly db: Db) {}

  /** All rows for the reminder, including soft-deleted tombstones (needed to resurrect ids). */
  async listForReminder(reminderId: string): Promise<Occurrence[]> {
    const rows = await this.db.getAllAsync<Row>(
      'SELECT * FROM occurrences WHERE reminder_id = ? ORDER BY scheduled_at, id',
      reminderId,
    );
    return rows.map(fromRow);
  }

  async listPending(): Promise<Occurrence[]> {
    const rows = await this.db.getAllAsync<Row>(
      `SELECT * FROM occurrences WHERE status = 'pending' AND deleted_at IS NULL ORDER BY fire_at, id`,
    );
    return rows.map(fromRow);
  }

  async listPast(sinceTs: number): Promise<Occurrence[]> {
    const rows = await this.db.getAllAsync<Row>(
      `SELECT * FROM occurrences WHERE status <> 'pending' AND deleted_at IS NULL AND fire_at >= ? ORDER BY fire_at DESC, id`,
      sinceTs,
    );
    return rows.map(fromRow);
  }

  async get(id: string): Promise<Occurrence | null> {
    const row = await this.db.getFirstAsync<Row>('SELECT * FROM occurrences WHERE id = ?', id);
    return row ? fromRow(row) : null;
  }

  /**
   * Upserts atomically in its own transaction, or — with `inTransaction` — as part of a transaction
   * the caller already opened (transactions do not nest).
   */
  async upsertMany(os: Occurrence[], opts: { inTransaction?: boolean } = {}): Promise<void> {
    if (os.length === 0) return;
    const write = async () => {
      for (const o of os) {
        await this.db.runAsync(
          `INSERT INTO occurrences (id, reminder_id, scheduled_at, fire_at, status, snooze_count, completed_at, updated_at, deleted_at, planned_tz)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             reminder_id = excluded.reminder_id, scheduled_at = excluded.scheduled_at,
             fire_at = excluded.fire_at, status = excluded.status,
             snooze_count = excluded.snooze_count, completed_at = excluded.completed_at,
             updated_at = excluded.updated_at, deleted_at = excluded.deleted_at,
             planned_tz = excluded.planned_tz`,
          o.id,
          o.reminderId,
          o.scheduledAt,
          o.fireAt,
          o.status,
          o.snoozeCount,
          o.completedAt,
          o.updatedAt,
          o.deletedAt,
          o.plannedTz,
        );
      }
    };
    if (opts.inTransaction) await write();
    else await this.db.withTransactionAsync(write);
  }

  /**
   * Hard-deletes non-pending rows with fire_at older than ts, and their sync outbox entries (there is
   * nothing left to push). Call inside a transaction so both go together. Returns the count.
   */
  async pruneBefore(ts: number): Promise<number> {
    const prunable = `status <> 'pending' AND fire_at < ?`;
    await this.db.runAsync(
      `DELETE FROM sync_outbox WHERE kind = 'occurrence' AND id IN (SELECT id FROM occurrences WHERE ${prunable})`,
      ts,
    );
    const res = await this.db.runAsync(`DELETE FROM occurrences WHERE ${prunable}`, ts);
    return res.changes;
  }

  /**
   * Records `zone` on rows written before zones were recorded (planned_tz NULL) that are still
   * pending or scheduled after `now`. Settled history keeps NULL. Returns the count.
   */
  async stampPlannedZone(zone: string, now: number): Promise<number> {
    const res = await this.db.runAsync(
      `UPDATE occurrences SET planned_tz = ?
       WHERE planned_tz IS NULL AND (status = 'pending' OR scheduled_at > ?)`,
      zone,
      now,
    );
    return res.changes;
  }

  /** Tombstones the reminder's pending rows scheduled after `after`. Returns the count. */
  async softDeleteFuturePending(reminderId: string, after: number, now: number): Promise<number> {
    const res = await this.db.runAsync(
      `UPDATE occurrences SET deleted_at = ?, updated_at = ?
       WHERE reminder_id = ? AND status = 'pending' AND scheduled_at > ? AND deleted_at IS NULL`,
      now,
      now,
      reminderId,
      after,
    );
    return res.changes;
  }
}
