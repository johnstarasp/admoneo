import { fromOccurrenceDoc, fromReminderDoc, toOccurrenceDoc, toReminderDoc } from '@/domain/sync-docs';
import type { Occurrence, Reminder } from '@/domain/types';
import {
  PULL_OVERLAP_MS,
  PUSH_BATCH_SIZE,
  type PullResult,
  type PushResult,
  type RemoteChanges,
  type RemoteStore,
} from '@/services/sync/remote-store';

type Coll = 'reminders' | 'occurrences';
type StoredDoc = { data: unknown; syncedAt: number };
type UserDocs = Record<Coll, Map<string, StoredDoc>>;
export type RemoteCall = { op: 'pull' | 'push' | 'deleteAll' | 'pruneHistory'; uid: string };

/** Each commit's server time is this far after the previous one: further apart than the pull overlap. */
const COMMIT_SPACING_MS = 10 * PULL_OVERLAP_MS;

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
  /** Doc ids the security rules deny: push skips them and counts them as rejected (all denied: push fails). */
  readonly deniedIds = new Set<string>();

  failNextPush(): void {
    this.failPush = true;
  }

  async pull(uid: string, since: number): Promise<PullResult> {
    this.calls.push({ op: 'pull', uid });
    const docs = this.docsOf(uid);
    const after = Math.max(0, since - PULL_OVERLAP_MS);
    let cursor = since;
    let skipped = 0;
    const decode = <T>(coll: Coll, fn: (id: string, d: unknown) => T | null): T[] => {
      const out: T[] = [];
      for (const [id, doc] of docs[coll]) {
        if (doc.syncedAt <= after) continue;
        cursor = Math.max(cursor, doc.syncedAt);
        const row = fn(id, doc.data);
        if (row) out.push(row);
        else skipped += 1;
      }
      return out;
    };
    const reminders = decode('reminders', fromReminderDoc);
    const occurrences = decode('occurrences', fromOccurrenceDoc);
    const result = { reminders, occurrences, cursor, skipped };
    this.pulls.push(result);
    return result;
  }

  async push(uid: string, changes: RemoteChanges): Promise<PushResult> {
    this.calls.push({ op: 'push', uid });
    // Copies taken now: what was read before the request went out.
    const reminders = changes.reminders.map((r) => ({ ...r }));
    const occurrences = changes.occurrences.map((o) => ({ ...o }));
    if (this.onPush) await this.onPush();
    if (this.failPush) {
      this.failPush = false;
      throw new Error('push failed');
    }
    const all = [...reminders, ...occurrences];
    if (all.length > 0 && all.every((row) => this.deniedIds.has(row.id))) {
      throw Object.assign(new Error('denied'), { code: 'firestore/permission-denied' });
    }
    const syncedAt = this.tick();
    const docs = this.docsOf(uid);
    let rejected = 0;
    for (const r of reminders) {
      if (this.deniedIds.has(r.id)) rejected += 1;
      else docs.reminders.set(r.id, { data: toReminderDoc(r), syncedAt });
    }
    for (const o of occurrences) {
      if (this.deniedIds.has(o.id)) rejected += 1;
      else docs.occurrences.set(o.id, { data: toOccurrenceDoc(o), syncedAt });
    }
    return { rejected };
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

  reminder(uid: string, id: string): Reminder | null {
    const doc = this.users.get(uid)?.reminders.get(id);
    return doc ? fromReminderDoc(id, doc.data) : null;
  }

  occurrence(uid: string, id: string): Occurrence | null {
    const doc = this.users.get(uid)?.occurrences.get(id);
    return doc ? fromOccurrenceDoc(id, doc.data) : null;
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
      docs = { reminders: new Map(), occurrences: new Map() };
      this.users.set(uid, docs);
    }
    return docs;
  }
}
