import { remoteWins } from '@/domain/sync-docs';
import type { Occurrence, Reminder } from '@/domain/types';

import type { Db } from './db/types';
import { OccurrenceRepository } from './occurrence-repository';
import { ReminderRepository } from './reminder-repository';

export type OutboxEntry = { seq: number; kind: 'reminder' | 'occurrence'; id: string };

/**
 * The sync outbox (rows changed locally, queued by database triggers) and the application of
 * remote changes without echoing them back into the outbox.
 */
export class SyncRepository {
  private readonly reminders: ReminderRepository;
  private readonly occurrences: OccurrenceRepository;

  constructor(private readonly db: Db) {
    this.reminders = new ReminderRepository(db);
    this.occurrences = new OccurrenceRepository(db);
  }

  async pendingOutbox(limit: number): Promise<OutboxEntry[]> {
    return this.db.getAllAsync<OutboxEntry>(
      'SELECT seq, kind, id FROM sync_outbox ORDER BY seq LIMIT ?',
      limit,
    );
  }

  /** Rows (tombstones included) for the entries; entries whose row no longer exists are dropped. */
  async loadForPush(entries: OutboxEntry[]): Promise<{ reminders: Reminder[]; occurrences: Occurrence[] }> {
    const reminders: Reminder[] = [];
    const occurrences: Occurrence[] = [];
    for (const e of entries) {
      if (e.kind === 'reminder') {
        const r = await this.reminders.getIncludingDeleted(e.id);
        if (r) reminders.push(r);
      } else {
        const o = await this.occurrences.get(e.id);
        if (o) occurrences.push(o);
      }
    }
    return { reminders, occurrences };
  }

  /** Removes pushed entries; one re-queued meanwhile (higher seq) survives. */
  async ack(entries: OutboxEntry[]): Promise<void> {
    for (const e of entries) {
      await this.db.runAsync(
        'DELETE FROM sync_outbox WHERE kind = ? AND id = ? AND seq <= ?',
        e.kind,
        e.id,
        e.seq,
      );
    }
  }

  /** Queues every reminder and occurrence row. Returns the number of rows queued. */
  async enqueueAll(): Promise<number> {
    const r = await this.db.runAsync(`INSERT OR REPLACE INTO sync_outbox (kind, id) SELECT 'reminder', id FROM reminders`);
    const o = await this.db.runAsync(`INSERT OR REPLACE INTO sync_outbox (kind, id) SELECT 'occurrence', id FROM occurrences`);
    return r.changes + o.changes;
  }

  /**
   * Last-write-wins merge of remote rows. Must run inside a transaction the caller opened
   * (transactions do not nest). Applied rows are not queued; a local row at least as new as the
   * remote one no longer needs pushing over it, so its outbox entry is dropped.
   */
  async applyRemote(changes: {
    reminders: Reminder[];
    occurrences: Occurrence[];
  }): Promise<{ applied: number }> {
    let applied = 0;
    await this.db.runAsync('UPDATE sync_flags SET applying_remote = 1 WHERE id = 1');
    try {
      for (const r of changes.reminders) {
        const local = await this.reminders.getIncludingDeleted(r.id);
        if (remoteWins(local?.updatedAt ?? null, r.updatedAt)) {
          await this.reminders.upsert(r);
          applied++;
        }
        if (local && r.updatedAt >= local.updatedAt) await this.dropEntry('reminder', r.id);
      }
      for (const o of changes.occurrences) {
        const local = await this.occurrences.get(o.id);
        if (remoteWins(local?.updatedAt ?? null, o.updatedAt)) {
          await this.occurrences.upsertMany([o], { inTransaction: true });
          applied++;
        }
        if (local && o.updatedAt >= local.updatedAt) await this.dropEntry('occurrence', o.id);
      }
    } finally {
      await this.db.runAsync('UPDATE sync_flags SET applying_remote = 0 WHERE id = 1');
    }
    return { applied };
  }

  async outboxSize(): Promise<number> {
    const row = await this.db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM sync_outbox');
    return row?.n ?? 0;
  }

  private async dropEntry(kind: OutboxEntry['kind'], id: string): Promise<void> {
    await this.db.runAsync('DELETE FROM sync_outbox WHERE kind = ? AND id = ?', kind, id);
  }
}
