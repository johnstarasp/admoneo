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

import { fromOccurrenceDoc, fromReminderDoc, toOccurrenceDoc, toReminderDoc } from '@/domain/sync-docs';

import {
  PULL_OVERLAP_MS,
  PULL_PAGE_SIZE,
  PUSH_BATCH_SIZE,
  REMOTE_TIMEOUT_MS,
  type PullResult,
  type RemoteChanges,
  type RemoteStore,
} from './remote-store';

type Collection = 'reminders' | 'occurrences';
type WriteItem = { coll: Collection; id: string; data: Record<string, unknown> };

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

async function pushAll(uid: string, changes: RemoteChanges): Promise<void> {
  const items: WriteItem[] = [
    ...changes.reminders.map((r) => ({ coll: 'reminders' as const, id: r.id, data: toReminderDoc(r) })),
    ...changes.occurrences.map((o) => ({ coll: 'occurrences' as const, id: o.id, data: toOccurrenceDoc(o) })),
  ];
  for (let i = 0; i < items.length; i += PUSH_BATCH_SIZE) {
    const batch = writeBatch(firestore());
    for (const { coll, id, data } of items.slice(i, i + PUSH_BATCH_SIZE)) {
      batch.set(doc(collectionPath(uid, coll), id), { ...data, syncedAt: serverTimestamp() });
    }
    await withTimeout(batch.commit());
  }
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

async function pullAll(uid: string, since: number): Promise<PullResult> {
  const reminders = await pullCollection(uid, 'reminders', since, fromReminderDoc);
  const occurrences = await pullCollection(uid, 'occurrences', since, fromOccurrenceDoc);
  const seen = [reminders.maxSyncedAt, occurrences.maxSyncedAt].filter((t): t is number => t !== null);
  return {
    reminders: reminders.rows,
    occurrences: occurrences.rows,
    skipped: reminders.skipped + occurrences.skipped,
    // Reminders are read before occurrences, so a doc committed in between can sit below this cursor;
    // the PULL_OVERLAP_MS re-read window covers it as long as a whole pull stays well under a minute.
    cursor: Math.max(since, ...seen),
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

export function createFirestoreRemoteStore(): RemoteStore {
  return {
    pull: pullAll,
    push: pushAll,
    deleteAll: async (uid) => {
      await deleteCollection(uid, 'reminders');
      await deleteCollection(uid, 'occurrences');
    },
  };
}
