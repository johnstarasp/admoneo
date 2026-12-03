import type { SQLiteBindValue } from 'expo-sqlite';

/** Minimal async database contract; expo-sqlite's SQLiteDatabase satisfies it structurally. */
export interface Db {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: SQLiteBindValue[]): Promise<{ changes: number }>;
  getAllAsync<T>(sql: string, ...params: SQLiteBindValue[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, ...params: SQLiteBindValue[]): Promise<T | null>;
  withTransactionAsync(fn: () => Promise<void>): Promise<void>;
}
