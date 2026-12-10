import type { OutboxKind } from '@/data/sync-repository';
import { fromCategoryDoc, fromNoteDoc, toCategoryDoc, toNoteDoc } from '@/domain/note-sync';
import type { Note, NoteCategory } from '@/domain/notes';
import { fromOccurrenceDoc, fromReminderDoc, toOccurrenceDoc, toReminderDoc, type RemoteReminder } from '@/domain/sync-docs';
import type { Occurrence } from '@/domain/types';
import {
  PULL_OVERLAP_MS,
  PUSH_BATCH_SIZE,
  type PullResult,
  type PushResult,
  type RemoteChanges,
  type RemoteStore,
} from '@/services/sync/remote-store';

type Coll = 'reminders' | 'occurrences' | 'notes' | 'noteCategories';
type StoredDoc = { data: unknown; syncedAt: number };
type UserDocs = Record<Coll, Map<string, StoredDoc>>;
export type RemoteCall = { op: 'pull' | 'push' | 'deleteAll' | 'pruneHistory'; uid: string };

const KIND_OF: Record<Coll, OutboxKind> = {
  reminders: 'reminder',
  occurrences: 'occurrence',
  notes: 'note',
  noteCategories: 'category',
};

/** Each commit's server time is this far after the previous one: further apart than the pull overlap. */
const COMMIT_SPACING_MS = 10 * PULL_OVERLAP_MS;

const emptyDocs = (): UserDocs => ({ reminders: new Map(), occurrences: new Map(), notes: new Map(), noteCategories: new Map() });

/**
 * In-memory RemoteStore: docs per uid stored encoded (like Firestore), decoded on pull so malformed
 * docs are skipped, with a monotonic fake server time per commit.
 */
export class FakeRemoteStore implements RemoteStore {
  readonly calls: RemoteCall[] = [];
  readonly pulls: PullResult[] = [];
  private readonly users = new Map<string, UserDocs>();
  private serverTime = 0;
  private failPush = false;
  /** Called after a push's rows are read but before it is acknowledged (simulates the request in flight). */
  onPush: (() => Promise<void>) | null = null;
  /** Doc ids the security rules deny: push skips them and counts them as rejected (all of a collection denied: deferred). */
  readonly deniedIds = new Set<string>();
  /** Collections the rules refuse as a whole (rules not deployed yet): their rows are deferred. */
  readonly deniedCollections = new Set<Coll>();

  failNextPush(): void {
    this.failPush = true;
  }

  async pull(uid: string, since: number, notesSince: number): Promise<PullResult> {
    this.calls.push({ op: 'pull', uid });
    const docs = this.docsOf(uid);
    let skipped = 0;
    const decode = <T>(coll: Coll, from: number, fn: (id: string, d: unknown) => T | null) => {
      const after = Math.max(0, from - PULL_OVERLAP_MS);
      let cursor = from;
      const rows: T[] = [];
      for (const [id, doc] of docs[coll]) {
        if (doc.syncedAt <= after) continue;
        cursor = Math.max(cursor, doc.syncedAt);
        const row = fn(id, doc.data);
        if (row) rows.push(row);
        else skipped += 1;
      }
      return { rows, cursor };
    };
    const categories = decode('noteCategories', notesSince, fromCategoryDoc);
    const notes = decode('notes', notesSince, fromNoteDoc);
    const reminders = decode('reminders', since, fromReminderDoc);
    const occurrences = decode('occurrences', since, fromOccurrenceDoc);
    const result: PullResult = {
      categories: categories.rows,
      notes: notes.rows,
      reminders: reminders.rows,
      occurrences: occurrences.rows,
      cursor: Math.max(reminders.cursor, occurrences.cursor),
      notesCursor: Math.max(categories.cursor, notes.cursor),
      skipped,
    };
    this.pulls.push(result);
    return result;
  }

  async push(uid: string, changes: RemoteChanges): Promise<PushResult> {
    this.calls.push({ op: 'push', uid });
    // Copies taken now: what was read before the request went out.
    const groups: [Coll, { id: string }[], (row: never) => unknown][] = [
      ['noteCategories', changes.categories.map((c) => ({ ...c })), toCategoryDoc as (row: never) => unknown],
      ['notes', changes.notes.map((n) => ({ ...n, items: n.items.map((i) => ({ ...i })) })), toNoteDoc as (row: never) => unknown],
      ['reminders', changes.reminders.map((r) => ({ ...r })), toReminderDoc as (row: never) => unknown],
      ['occurrences', changes.occurrences.map((o) => ({ ...o })), toOccurrenceDoc as (row: never) => unknown],
    ];
    if (this.onPush) await this.onPush();
    if (this.failPush) {
      this.failPush = false;
      throw new Error('push failed');
    }
    const syncedAt = this.tick();
    const docs = this.docsOf(uid);
    const out: PushResult = { rejected: 0, deferred: [] };
    for (const [coll, rows, encode] of groups) {
      if (rows.length === 0) continue;
      if (this.deniedCollections.has(coll) || rows.every((row) => this.deniedIds.has(row.id))) {
        for (const row of rows) out.deferred.push({ kind: KIND_OF[coll], id: row.id });
        continue;
      }
      for (const row of rows) {
        if (this.deniedIds.has(row.id)) out.rejected += 1;
        else docs[coll].set(row.id, { data: encode(row as never), syncedAt });
      }
    }
    return out;
  }

  async pruneHistory(uid: string, before: number): Promise<number> {
    this.calls.push({ op: 'pruneHistory', uid });
    const docs = this.docsOf(uid).occurrences;
    const prunable = [...docs]
      .map(([id, d]) => ({ id, o: fromOccurrenceDoc(id, d.data) }))
      .filter(({ o }) => o !== null && o.fireAt < before && (o.status !== 'pending' || o.deletedAt !== null))
      .slice(0, PUSH_BATCH_SIZE);
    for (const { id } of prunable) docs.delete(id);
    return prunable.length;
  }

  async deleteAll(uid: string): Promise<void> {
    this.calls.push({ op: 'deleteAll', uid });
    this.users.delete(uid);
  }

  /** Writes a raw doc as another client would (it may be malformed). */
  putRaw(uid: string, coll: Coll, id: string, data: unknown): void {
    this.docsOf(uid)[coll].set(id, { data, syncedAt: this.tick() });
  }

  /** The raw stored doc, as another client would read it. */
  raw(uid: string, coll: Coll, id: string): unknown {
    return this.users.get(uid)?.[coll].get(id)?.data;
  }

  reminder(uid: string, id: string): RemoteReminder | null {
    const doc = this.users.get(uid)?.reminders.get(id);
    return doc ? fromReminderDoc(id, doc.data) : null;
  }

  occurrence(uid: string, id: string): Occurrence | null {
    const doc = this.users.get(uid)?.occurrences.get(id);
    return doc ? fromOccurrenceDoc(id, doc.data) : null;
  }

  note(uid: string, id: string): Note | null {
    const doc = this.users.get(uid)?.notes.get(id);
    return doc ? fromNoteDoc(id, doc.data) : null;
  }

  category(uid: string, id: string): NoteCategory | null {
    const doc = this.users.get(uid)?.noteCategories.get(id);
    return doc ? fromCategoryDoc(id, doc.data) : null;
  }

  occurrenceIdsOf(uid: string, reminderId: string): string[] {
    const docs = this.users.get(uid)?.occurrences ?? new Map<string, StoredDoc>();
    return [...docs.keys()].filter((id) => fromOccurrenceDoc(id, docs.get(id)?.data)?.reminderId === reminderId).sort();
  }

  count(op: RemoteCall['op']): number {
    return this.calls.filter((c) => c.op === op).length;
  }

  private tick(): number {
    this.serverTime += COMMIT_SPACING_MS;
    return this.serverTime;
  }

  private docsOf(uid: string): UserDocs {
    let docs = this.users.get(uid);
    if (!docs) {
      docs = emptyDocs();
      this.users.set(uid, docs);
    }
    return docs;
  }
}
