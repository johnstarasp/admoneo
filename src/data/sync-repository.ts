import { mergeCategory, mergeNote, sameCategoryDoc, sameNoteDoc } from '@/domain/note-sync';
import type { Note, NoteCategory } from '@/domain/notes';
import { compareOccurrenceVersions, remoteWins, type RemoteReminder } from '@/domain/sync-docs';
import type { Occurrence, Reminder } from '@/domain/types';

import type { Db } from './db/types';
import { NoteCategoryRepository } from './note-category-repository';
import { NoteRepository } from './note-repository';
import { OccurrenceRepository } from './occurrence-repository';
import { ReminderRepository } from './reminder-repository';

export type OutboxKind = 'reminder' | 'occurrence' | 'note' | 'category';
export type OutboxEntry = { seq: number; kind: OutboxKind; id: string };

export type PushRows = { reminders: Reminder[]; occurrences: Occurrence[]; notes: Note[]; categories: NoteCategory[] };

/** What applying remote notes did: rows written, and the notes whose stored version changed or got deleted here. */
export type NotesApplyResult = { applied: number; changedNoteIds: string[]; deletedNoteIds: string[] };

/**
 * The sync outbox (rows changed locally, queued by database triggers) and the application of
 * remote changes without echoing them back into the outbox.
 */
export class SyncRepository {
  private readonly reminders: ReminderRepository;
  private readonly occurrences: OccurrenceRepository;
  private readonly notes: NoteRepository;
  private readonly categories: NoteCategoryRepository;

  constructor(private readonly db: Db) {
    this.reminders = new ReminderRepository(db);
    this.occurrences = new OccurrenceRepository(db);
    this.notes = new NoteRepository(db);
    this.categories = new NoteCategoryRepository(db);
  }

  /** The oldest entries with a seq above `afterSeq` (a run pages past entries it could not push yet). */
  async pendingOutbox(limit: number, afterSeq = 0): Promise<OutboxEntry[]> {
    return this.db.getAllAsync<OutboxEntry>(
      'SELECT seq, kind, id FROM sync_outbox WHERE seq > ? ORDER BY seq LIMIT ?',
      afterSeq,
      limit,
    );
  }

  /** Rows (tombstones included) for the entries; entries whose row no longer exists are dropped. */
  async loadForPush(entries: OutboxEntry[]): Promise<PushRows> {
    const rows: PushRows = { reminders: [], occurrences: [], notes: [], categories: [] };
    for (const e of entries) {
      switch (e.kind) {
        case 'reminder': {
          const r = await this.reminders.getIncludingDeleted(e.id);
          if (r) rows.reminders.push(r);
          break;
        }
        case 'occurrence': {
          const o = await this.occurrences.get(e.id);
          if (o) rows.occurrences.push(o);
          break;
        }
        case 'note': {
          const n = await this.notes.getIncludingDeleted(e.id);
          if (n) rows.notes.push(n);
          break;
        }
        case 'category': {
          const c = await this.categories.getIncludingDeleted(e.id);
          if (c) rows.categories.push(c);
          break;
        }
      }
    }
    return rows;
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

  /** Queues every reminder, occurrence, note and category row. Returns the number of rows queued. */
  async enqueueAll(): Promise<number> {
    let queued = 0;
    for (const [kind, table] of [
      ['reminder', 'reminders'],
      ['occurrence', 'occurrences'],
      ['note', 'notes'],
      ['category', 'note_categories'],
    ] as const) {
      const r = await this.db.runAsync(`INSERT OR REPLACE INTO sync_outbox (kind, id) SELECT '${kind}', id FROM ${table}`);
      queued += r.changes;
    }
    return queued;
  }

  /**
   * Merges remote rows: reminders by last write wins (`remoteWins`), occurrences by
   * `compareOccurrenceVersions`. Must run inside a transaction the caller opened (transactions do
   * not nest). Applied rows are not queued. A local row the remote version wins or ties no longer
   * needs pushing, so its outbox entry is dropped; a local row that strictly wins is queued, so a
   * stale remote doc (an older push that overwrote a newer one) is written over again.
   *
   * The note link: a doc without the field (an older app) keeps the local link; a link to a note
   * deleted here is stored as none; on a tie, a link this device lacks is adopted (the other device
   * queued its links once at upgrade, with their clocks unchanged).
   */
  async applyRemote(changes: {
    reminders: RemoteReminder[];
    occurrences: Occurrence[];
  }): Promise<{ applied: number }> {
    let applied = 0;
    await this.setApplying(true);
    try {
      for (const remote of changes.reminders) {
        const local = await this.reminders.getIncludingDeleted(remote.id);
        const noteId = await this.linkToStore(remote.noteId === undefined ? (local?.noteId ?? null) : remote.noteId);
        const r: Reminder = { ...remote, noteId };
        if (remoteWins(local?.updatedAt ?? null, r.updatedAt)) {
          await this.reminders.upsert(r);
          applied++;
        } else if (local && local.updatedAt === r.updatedAt && local.noteId === null && noteId !== null) {
          await this.db.runAsync('UPDATE reminders SET note_id = ? WHERE id = ?', noteId, r.id);
          applied++;
        }
        if (local) await this.settleEntry('reminder', r.id, Math.sign(r.updatedAt - local.updatedAt));
      }
      for (const o of changes.occurrences) {
        const local = await this.occurrences.get(o.id);
        const order = local ? Math.sign(compareOccurrenceVersions(o, local)) : 1;
        if (order > 0) {
          await this.occurrences.upsertMany([o], { inTransaction: true });
          applied++;
        }
        if (local) await this.settleEntry('occurrence', o.id, order);
      }
    } finally {
      await this.setApplying(false);
    }
    return { applied };
  }

  /**
   * Merges remote notes and categories group by group (`mergeNote` / `mergeCategory`: deletion wins, otherwise each
   * field group by its own clock). Must run inside a transaction the caller opened. Writes made here are not queued;
   * a merged row that differs from the remote doc (the local side won a group) is queued, and one that matches it
   * drops its entry. A note deleted by the remote also unlinks this device's reminders, locally.
   */
  async applyRemoteNotes(changes: { notes: Note[]; categories: NoteCategory[] }): Promise<NotesApplyResult> {
    const result: NotesApplyResult = { applied: 0, changedNoteIds: [], deletedNoteIds: [] };
    await this.setApplying(true);
    try {
      for (const remote of changes.categories) {
        const local = await this.categories.getIncludingDeleted(remote.id);
        const merged = mergeCategory(local, remote);
        if (merged !== local) {
          await this.categories.upsert(merged);
          result.applied++;
        }
        if (local) await this.settleEntry('category', remote.id, sameCategoryDoc(merged, remote) ? 0 : -1);
      }
      for (const remote of changes.notes) {
        const local = await this.notes.getIncludingDeleted(remote.id);
        const merged = mergeNote(local, remote);
        if (merged !== local) {
          await this.notes.upsert(merged);
          result.applied++;
          result.changedNoteIds.push(remote.id);
          if (merged.deletedAt !== null && local !== null && local.deletedAt === null) {
            result.deletedNoteIds.push(remote.id);
            // Not clearNoteLink: it would reset the applying flag in the middle of this apply.
            await this.db.runAsync('UPDATE reminders SET note_id = NULL WHERE note_id = ?', remote.id);
          }
        }
        if (local) await this.settleEntry('note', remote.id, sameNoteDoc(merged, remote) ? 0 : -1);
      }
    } finally {
      await this.setApplying(false);
    }
    return result;
  }

  async outboxSize(): Promise<number> {
    const row = await this.db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM sync_outbox');
    return row?.n ?? 0;
  }

  /** A link to a note tombstoned on this device is stored as none; an unknown note may still arrive, so it is kept. */
  private async linkToStore(noteId: string | null): Promise<string | null> {
    if (noteId === null) return null;
    const row = await this.db.getFirstAsync<{ deleted_at: number | null }>('SELECT deleted_at FROM notes WHERE id = ?', noteId);
    return row && row.deleted_at !== null ? null : noteId;
  }

  private async setApplying(on: boolean): Promise<void> {
    await this.db.runAsync('UPDATE sync_flags SET applying_remote = ? WHERE id = 1', on ? 1 : 0);
  }

  /** `remoteOrder`: the remote version wins (1), ties (0) or loses (-1) against the local row. */
  private async settleEntry(kind: OutboxKind, id: string, remoteOrder: number): Promise<void> {
    if (remoteOrder >= 0) {
      await this.db.runAsync('DELETE FROM sync_outbox WHERE kind = ? AND id = ?', kind, id);
    } else {
      await this.db.runAsync('INSERT OR IGNORE INTO sync_outbox (kind, id) VALUES (?, ?)', kind, id);
    }
  }
}
