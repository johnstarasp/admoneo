import type { Db } from './db/types';

/**
 * Keys of native alarm actions already applied. Recorded in the same transaction as the change the
 * action made, so a retried action (after a crash or failure) is recognised and never applied twice.
 */
export class AppliedActionRepository {
  constructor(private readonly db: Db) {}

  async has(key: string): Promise<boolean> {
    return (await this.db.getFirstAsync<{ key: string }>('SELECT key FROM applied_actions WHERE key = ?', key)) !== null;
  }

  async record(key: string, at: number): Promise<void> {
    await this.db.runAsync('INSERT OR IGNORE INTO applied_actions (key, applied_at) VALUES (?, ?)', key, at);
  }

  async pruneBefore(ts: number): Promise<number> {
    return (await this.db.runAsync('DELETE FROM applied_actions WHERE applied_at < ?', ts)).changes;
  }
}
