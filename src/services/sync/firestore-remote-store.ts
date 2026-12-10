import { getApp } from '@react-native-firebase/app';
import {
  Timestamp,
  collection,
  doc,
  getDocs,
  initializeFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  where,
  writeBatch,
  type Firestore,
} from '@react-native-firebase/firestore';

import type { OutboxKind } from '@/data/sync-repository';
import { fromCategoryDoc, fromNoteDoc, toCategoryDoc, toNoteDoc } from '@/domain/note-sync';
import { fromOccurrenceDoc, fromReminderDoc, toOccurrenceDoc, toReminderDoc } from '@/domain/sync-docs';

import {
  PULL_OVERLAP_MS,
  PULL_PAGE_SIZE,
  PUSH_BATCH_SIZE,
  REMOTE_TIMEOUT_MS,
  type PullResult,
  type PushResult,
  type RemoteChanges,
  type RemoteStore,
} from './remote-store';

type Collection = 'reminders' | 'occurrences' | 'notes' | 'noteCategories';
type WriteItem = { id: string; data: Record<string, unknown> };

const KIND_OF: Record<Collection, OutboxKind> = {
  reminders: 'reminder',
  occurrences: 'occurrence',
  notes: 'note',
  noteCategories: 'category',
};

/** Every collection under the user's doc; account deletion empties them all. */
const ALL_COLLECTIONS: readonly Collection[] = ['noteCategories', 'notes', 'reminders', 'occurrences'];

/**
 * After a denied batch, docs are written one by one. This many denials in a row with none accepted means the
 * collection (rules not deployed yet) or the account is refused, not single docs: the rest is deferred unwritten.
 */
const PROBE_DENIALS = 3;

let db: Firestore | null = null;

/** SQLite is the cache, so Firestore keeps no local persistence of its own. */
function firestore(): Firestore {
  db ??= initializeFirestore(getApp(), { persistence: false });
  return db;
}

/** Rejects when one Firestore request (a page read or a batch commit) is not answered within REMOTE_TIMEOUT_MS. */
function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Remote store call timed out')), REMOTE_TIMEOUT_MS);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

const collectionPath = (uid: string, coll: Collection) => collection(firestore(), 'users', uid, coll);

const isPermissionDenied = (e: unknown): boolean =>
  typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'firestore/permission-denied';

function commitWrites(uid: string, coll: Collection, items: WriteItem[]): Promise<void> {
  const batch = writeBatch(firestore());
  for (const { id, data } of items) {
    batch.set(doc(collectionPath(uid, coll), id), { ...data, syncedAt: serverTimestamp() });
  }
  return withTimeout(batch.commit());
}

/**
 * Writes one collection's docs in batches. A denied batch is retried doc by doc: docs denied on their own are
 * rejected (dropped). A batch refused as a whole (every doc, or PROBE_DENIALS in a row with none accepted) is
 * deferred together with every later batch of the collection: those rows stay queued until the rules allow them.
 */
async function pushCollection(uid: string, coll: Collection, items: WriteItem[], out: PushResult): Promise<void> {
  const defer = (rest: WriteItem[]) => {
    for (const { id } of rest) out.deferred.push({ kind: KIND_OF[coll], id });
  };
  for (let i = 0; i < items.length; i += PUSH_BATCH_SIZE) {
    const chunk = items.slice(i, i + PUSH_BATCH_SIZE);
    try {
      await commitWrites(uid, coll, chunk);
      continue;
    } catch (e) {
      if (!isPermissionDenied(e)) throw e;
    }
    let accepted = 0;
    let refused = 0;
    for (const item of chunk) {
      if (accepted === 0 && refused >= PROBE_DENIALS) break;
      try {
        await commitWrites(uid, coll, [item]);
        accepted += 1;
      } catch (single) {
        if (!isPermissionDenied(single)) throw single;
        refused += 1;
      }
    }
    if (accepted === 0) {
      defer(items.slice(i));
      return;
    }
    out.rejected += refused;
  }
}

async function pushAll(uid: string, changes: RemoteChanges): Promise<PushResult> {
  const out: PushResult = { rejected: 0, deferred: [] };
  const byCollection: [Collection, WriteItem[]][] = [
    ['noteCategories', changes.categories.map((c) => ({ id: c.id, data: toCategoryDoc(c) }))],
    ['notes', changes.notes.map((n) => ({ id: n.id, data: toNoteDoc(n) }))],
    ['reminders', changes.reminders.map((r) => ({ id: r.id, data: toReminderDoc(r) }))],
    ['occurrences', changes.occurrences.map((o) => ({ id: o.id, data: toOccurrenceDoc(o) }))],
  ];
  for (const [coll, items] of byCollection) if (items.length > 0) await pushCollection(uid, coll, items, out);
  return out;
}

type Decoded<T> = { rows: T[]; skipped: number; maxSyncedAt: number | null };

async function pullCollection<T>(
  uid: string,
  coll: Collection,
  since: number,
  decode: (id: string, data: unknown) => T | null,
): Promise<Decoded<T>> {
  const out: Decoded<T> = { rows: [], skipped: 0, maxSyncedAt: null };
  const after = Timestamp.fromMillis(Math.max(0, since - PULL_OVERLAP_MS));
  let last: unknown = null;
  for (;;) {
    const constraints = [where('syncedAt', '>', after), orderBy('syncedAt'), limit(PULL_PAGE_SIZE)];
    const q = query(collectionPath(uid, coll), ...constraints, ...(last ? [startAfter(last)] : []));
    const snap = await withTimeout(getDocs(q));
    for (const d of snap.docs) {
      const { syncedAt, ...data } = d.data() as Record<string, unknown>;
      if (syncedAt instanceof Timestamp) out.maxSyncedAt = Math.max(out.maxSyncedAt ?? 0, syncedAt.toMillis());
      const row = decode(d.id, data);
      if (row) out.rows.push(row);
      else out.skipped += 1;
    }
    if (snap.docs.length < PULL_PAGE_SIZE) return out;
    last = snap.docs[snap.docs.length - 1];
  }
}

const cursorOf = (since: number, ...decoded: Decoded<unknown>[]): number =>
  Math.max(since, ...decoded.map((d) => d.maxSyncedAt).filter((t): t is number => t !== null));

async function pullAll(uid: string, since: number, notesSince: number): Promise<PullResult> {
  // Collections are read one after another (notes before the reminders that link to them), so a doc committed in
  // between can sit below a cursor; the PULL_OVERLAP_MS re-read window covers it while a pull stays under a minute.
  const categories = await pullCollection(uid, 'noteCategories', notesSince, fromCategoryDoc);
  const notes = await pullCollection(uid, 'notes', notesSince, fromNoteDoc);
  const reminders = await pullCollection(uid, 'reminders', since, fromReminderDoc);
  const occurrences = await pullCollection(uid, 'occurrences', since, fromOccurrenceDoc);
  return {
    categories: categories.rows,
    notes: notes.rows,
    reminders: reminders.rows,
    occurrences: occurrences.rows,
    skipped: categories.skipped + notes.skipped + reminders.skipped + occurrences.skipped,
    cursor: cursorOf(since, reminders, occurrences),
    notesCursor: cursorOf(notesSince, categories, notes),
  };
}

async function deleteCollection(uid: string, coll: Collection): Promise<void> {
  for (;;) {
    const snap = await withTimeout(getDocs(query(collectionPath(uid, coll), limit(PUSH_BATCH_SIZE))));
    if (snap.docs.length === 0) return;
    const batch = writeBatch(firestore());
    for (const d of snap.docs) batch.delete(doc(collectionPath(uid, coll), d.id));
    await withTimeout(batch.commit());
  }
}

/** One query on fireAt alone (no composite index); status and tombstone are checked here. */
async function pruneHistory(uid: string, before: number): Promise<number> {
  const q = query(collectionPath(uid, 'occurrences'), where('fireAt', '<', before), orderBy('fireAt'), limit(PUSH_BATCH_SIZE));
  const snap = await withTimeout(getDocs(q));
  const settled = snap.docs.filter((d) => {
    const { status, deletedAt } = d.data() as Record<string, unknown>;
    return status !== 'pending' || (deletedAt !== null && deletedAt !== undefined);
  });
  if (settled.length === 0) return 0;
  const batch = writeBatch(firestore());
  for (const d of settled) batch.delete(doc(collectionPath(uid, 'occurrences'), d.id));
  await withTimeout(batch.commit());
  return settled.length;
}

export function createFirestoreRemoteStore(): RemoteStore {
  return {
    pull: pullAll,
    push: pushAll,
    pruneHistory,
    deleteAll: async (uid) => {
      for (const coll of ALL_COLLECTIONS) await deleteCollection(uid, coll);
    },
  };
}
