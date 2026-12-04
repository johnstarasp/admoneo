import type { Occurrence, Reminder } from '@/domain/types';

export type RemoteChanges = { reminders: Reminder[]; occurrences: Occurrence[] };
export type PullResult = RemoteChanges & { cursor: number; skipped: number };
/** `rejected`: docs the security rules refused, dropped (written one by one after their batch was denied). */
export type PushResult = { rejected: number };

export interface RemoteStore {
  /** Docs with syncedAt > since - PULL_OVERLAP_MS, all pages; cursor = max syncedAt seen (ms), never below `since`. */
  pull(uid: string, since: number): Promise<PullResult>;
  /**
   * Writes the rows (≤ PUSH_BATCH_SIZE docs per batch) with syncedAt = serverTimestamp(); resolves when
   * acknowledged. A batch denied by the rules is retried doc by doc, skipping the docs denied on their
   * own; when every doc of the batch is denied (an auth problem, not bad docs) the push rejects.
   */
  push(uid: string, changes: RemoteChanges): Promise<PushResult>;
  /**
   * Deletes up to PUSH_BATCH_SIZE occurrence docs with fireAt < before that are settled (non-pending) or
   * tombstoned (history past retention); live pending docs and reminder docs are kept. Returns the count.
   */
  pruneHistory(uid: string, before: number): Promise<number>;
  /** Deletes every doc under users/{uid}. */
  deleteAll(uid: string): Promise<void>;
}

export const PUSH_BATCH_SIZE = 400;
export const PULL_PAGE_SIZE = 500;
export const PULL_OVERLAP_MS = 60_000;
/** Per Firestore request (each page read, each batch commit), not per call. */
export const REMOTE_TIMEOUT_MS = 20_000;
