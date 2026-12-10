import type { ChecklistItem, Note, NoteKind } from '@/domain/notes';
import { searchTextOf } from '@/domain/notes';

import type { Db } from './db/types';

type Row = {
  id: string;
  kind: string;
  title: string;
  body: string;
  items_json: string;
  category_id: string | null;
  pinned: number;
  archived: number;
  position: number;
  pinned_position: number | null;
  created_at: number;
  updated_at: number;
  position_updated_at: number;
  pin_updated_at: number;
  deleted_at: number | null;
  search_text: string;
};

const isItem = (x: unknown): x is ChecklistItem => {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return typeof o.id === 'string' && typeof o.text === 'string' && typeof o.done === 'boolean';
};

/** Corrupt `items_json` reads as no items, and malformed entries are dropped, instead of breaking every list. */
const parseItems = (json: string): ChecklistItem[] => {
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter(isItem) : [];
  } catch {
    return [];
  }
};

const fromRow = (r: Row): Note => ({
  id: r.id,
  kind: r.kind as NoteKind,
  title: r.title,
  body: r.body,
  items: parseItems(r.items_json),
  categoryId: r.category_id,
  pinned: r.pinned === 1,
  archived: r.archived === 1,
  position: r.position,
  pinnedPosition: r.pinned_position,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  positionUpdatedAt: r.position_updated_at,
  pinUpdatedAt: r.pin_updated_at,
  deletedAt: r.deleted_at,
  searchText: r.search_text,
});

export class NoteRepository {
  constructor(private readonly db: Db) {}

  /** Non-deleted notes, archived included. */
  async listAll(): Promise<Note[]> {
    const rows = await this.db.getAllAsync<Row>(
      'SELECT * FROM notes WHERE deleted_at IS NULL ORDER BY position, id',
    );
    return rows.map(fromRow);
  }

  async get(id: string): Promise<Note | null> {
    const row = await this.db.getFirstAsync<Row>(
      'SELECT * FROM notes WHERE id = ? AND deleted_at IS NULL',
      id,
    );
    return row ? fromRow(row) : null;
  }

  /** Like `get`, but also returns a tombstoned (deleted) note. */
  async getIncludingDeleted(id: string): Promise<Note | null> {
    const row = await this.db.getFirstAsync<Row>('SELECT * FROM notes WHERE id = ?', id);
    return row ? fromRow(row) : null;
  }

  async upsert(n: Note): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO notes (id, kind, title, body, items_json, category_id, pinned, archived, position, pinned_position, search_text, created_at, updated_at, position_updated_at, pin_updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         kind = excluded.kind, title = excluded.title, body = excluded.body,
         items_json = excluded.items_json, category_id = excluded.category_id,
         pinned = excluded.pinned, archived = excluded.archived, position = excluded.position,
         pinned_position = excluded.pinned_position, search_text = excluded.search_text,
         created_at = excluded.created_at, updated_at = excluded.updated_at,
         position_updated_at = excluded.position_updated_at, pin_updated_at = excluded.pin_updated_at,
         deleted_at = excluded.deleted_at`,
      n.id,
      n.kind,
      n.title,
      n.body,
      JSON.stringify(n.items),
      n.categoryId,
      n.pinned ? 1 : 0,
      n.archived ? 1 : 0,
      n.position,
      n.pinnedPosition,
      searchTextOf(n),
      n.createdAt,
      n.updatedAt,
      n.positionUpdatedAt,
      n.pinUpdatedAt,
      n.deletedAt,
    );
  }

  async tombstone(id: string, now: number): Promise<void> {
    await this.db.runAsync('UPDATE notes SET deleted_at = ?, updated_at = ? WHERE id = ?', now, now, id);
  }

  /**
   * Writes 1..n into `field` following the order of `ids`. Only that field's clock moves (never `updated_at`), so a
   * renumber can't overwrite an edit made on another device. Call inside the caller's transaction.
   */
  async renumber(ids: string[], field: 'position' | 'pinnedPosition', now: number): Promise<void> {
    const [column, clock] = field === 'position' ? ['position', 'position_updated_at'] : ['pinned_position', 'pin_updated_at'];
    for (const [i, id] of ids.entries()) {
      await this.db.runAsync(`UPDATE notes SET ${column} = ?, ${clock} = ? WHERE id = ?`, i + 1, now, id);
    }
  }

  /** Detaches every note of a deleted category. */
  async clearCategory(categoryId: string, now: number): Promise<void> {
    await this.db.runAsync(
      'UPDATE notes SET category_id = NULL, updated_at = ? WHERE category_id = ?',
      now,
      categoryId,
    );
  }

  async maxPosition(): Promise<number | null> {
    const row = await this.db.getFirstAsync<{ m: number | null }>(
      'SELECT MAX(position) AS m FROM notes WHERE deleted_at IS NULL',
    );
    return row?.m ?? null;
  }
}
