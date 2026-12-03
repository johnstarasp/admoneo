import Database from 'better-sqlite3';

import type { Db } from '@/data/db/types';

type Bind = string | number | null | Uint8Array;

/** In-memory better-sqlite3 adapter satisfying the async `Db` contract. */
export function createNodeDb(): Db {
  const raw = new Database(':memory:');
  return {
    async execAsync(sql) {
      raw.exec(sql);
    },
    async runAsync(sql, ...params) {
      const res = raw.prepare(sql).run(...(params as Bind[]));
      return { changes: res.changes };
    },
    async getAllAsync<T>(sql: string, ...params: Bind[]) {
      return raw.prepare(sql).all(...params) as T[];
    },
    async getFirstAsync<T>(sql: string, ...params: Bind[]) {
      return (raw.prepare(sql).get(...params) as T | undefined) ?? null;
    },
    async withTransactionAsync(fn) {
      raw.exec('BEGIN');
      try {
        await fn();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
}
