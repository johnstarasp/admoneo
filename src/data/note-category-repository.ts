import type { CategoryColor, CategoryIcon, DefaultCategoryKey, NoteCategory } from '@/domain/notes';
import { DEFAULT_CATEGORIES } from '@/domain/notes';

import type { Db } from './db/types';

type Row = {
  id: string;
  name: string | null;
  default_key: string | null;
  color: string;
  icon: string;
  position: number;
  created_at: number;
  updated_at: number;
  position_updated_at: number;
  deleted_at: number | null;
};

const fromRow = (r: Row): NoteCategory => ({
  id: r.id,
  name: r.name,
  defaultKey: r.default_key as DefaultCategoryKey | null,
  color: r.color as CategoryColor,
  icon: r.icon as CategoryIcon,
  position: r.position,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  positionUpdatedAt: r.position_updated_at,
  deletedAt: r.deleted_at,
});

export class NoteCategoryRepository {
  constructor(private readonly db: Db) {}

  /** Non-deleted categories, by position. */
  async listAll(): Promise<NoteCategory[]> {
    const rows = await this.db.getAllAsync<Row>(
      'SELECT * FROM note_categories WHERE deleted_at IS NULL ORDER BY position, id',
    );
    return rows.map(fromRow);
  }

  async get(id: string): Promise<NoteCategory | null> {
    const row = await this.db.getFirstAsync<Row>(
      'SELECT * FROM note_categories WHERE id = ? AND deleted_at IS NULL',
      id,
    );
    return row ? fromRow(row) : null;
  }

  /** Like `get`, but also returns a tombstoned (deleted) category. */
  async getIncludingDeleted(id: string): Promise<NoteCategory | null> {
    const row = await this.db.getFirstAsync<Row>('SELECT * FROM note_categories WHERE id = ?', id);
    return row ? fromRow(row) : null;
  }

  async upsert(c: NoteCategory): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO note_categories (id, name, default_key, color, icon, position, created_at, updated_at, position_updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name, default_key = excluded.default_key, color = excluded.color,
         icon = excluded.icon, position = excluded.position, created_at = excluded.created_at,
         updated_at = excluded.updated_at, position_updated_at = excluded.position_updated_at,
         deleted_at = excluded.deleted_at`,
      c.id,
      c.name,
      c.defaultKey,
      c.color,
      c.icon,
      c.position,
      c.createdAt,
      c.updatedAt,
      c.positionUpdatedAt,
      c.deletedAt,
    );
  }

  async tombstone(id: string, now: number): Promise<void> {
    await this.db.runAsync(
      'UPDATE note_categories SET deleted_at = ?, updated_at = ? WHERE id = ?',
      now,
      now,
      id,
    );
  }

  /** True for any stored category, deleted ones included. */
  async everExisted(id: string): Promise<boolean> {
    const row = await this.db.getFirstAsync<{ n: number }>(
      'SELECT COUNT(*) AS n FROM note_categories WHERE id = ?',
      id,
    );
    return (row?.n ?? 0) > 0;
  }

  /**
   * Inserts the built-in categories that were never stored; returns how many were inserted. Their clocks are 0, so a
   * version of them already in the backup (renamed, moved or deleted on another phone) always wins over this seed.
   */
  async seedDefaults(now: number): Promise<number> {
    let inserted = 0;
    for (const [i, d] of DEFAULT_CATEGORIES.entries()) {
      const result = await this.db.runAsync(
        `INSERT OR IGNORE INTO note_categories (id, name, default_key, color, icon, position, created_at, updated_at, position_updated_at, deleted_at)
         VALUES (?, NULL, ?, ?, ?, ?, ?, 0, 0, NULL)`,
        d.id,
        d.key,
        d.color,
        d.icon,
        i + 1,
        now,
      );
      inserted += result.changes;
    }
    return inserted;
  }
}
