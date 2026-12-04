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
  type PushResult,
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

const isPermissionDenied = (e: unknown): boolean =>
  typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'firestore/permission-denied';

function commitWrites(uid: string, items: WriteItem[]): Promise<void> {
  const batch = writeBatch(firestore());
  for (const { coll, id, data } of items) {
    batch.set(doc(collectionPath(uid, coll), id), { ...data, syncedAt: serverTimestamp() });
  }
  return withTimeout(batch.commit());
}

async function pushAll(uid: string, changes: RemoteChanges): Promise<PushResult> {
  const items: WriteItem[] = [
    ...changes.reminders.map((r) => ({ coll: 'reminders' as const, id: r.id, data: toReminderDoc(r) })),
    ...changes.occurrences.map((o) => ({ coll: 'occurrences' as const, id: o.id, data: toOccurrenceDoc(o) })),
  ];
  let rejected = 0;
  for (let i = 0; i < items.length; i += PUSH_BATCH_SIZE) {
    const chunk = items.slice(i, i + PUSH_BATCH_SIZE);
    try {
      await commitWrites(uid, chunk);
    } catch (e) {
      if (!isPermissionDenied(e)) throw e;
      // One doc the rules refuse fails its whole batch: write them one by one and skip the refused ones.
      let accepted = 0;
      let refused = 0;
      for (const item of chunk) {
        try {
          await commitWrites(uid, [item]);
          accepted += 1;
        } catch (single) {
          if (!isPermissionDenied(single)) throw single;
          refused += 1;
        }
      }
      // Every doc refused: the account (auth) is denied, not the docs. Fail so the outbox is kept.
      if (accepted === 0) throw e;
      rejected += refused;
    }
  }
  return { rejected };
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
      await deleteCollection(uid, 'reminders');
      await deleteCollection(uid, 'occurrences');
    },
  };
}
