import type { OutboxKind, PushRows } from '@/data/sync-repository';
import type { Note, NoteCategory } from '@/domain/notes';
import type { RemoteReminder } from '@/domain/sync-docs';
import type { Occurrence } from '@/domain/types';

/** What a push writes: every kind of row the outbox holds. */
export type RemoteChanges = PushRows;
/** What a pull reads back (a reminder may come without its note link: an older app wrote it). */
export type PulledChanges = {
  reminders: RemoteReminder[];
  occurrences: Occurrence[];
  notes: Note[];
  categories: NoteCategory[];
};
/**
 * `cursor` covers reminders and occurrences, `notesCursor` notes and categories: an upgraded device starts the notes
 * cursor at 0 even when it synced reminders long after another device pushed its notes.
 */
export type PullResult = PulledChanges & { cursor: number; notesCursor: number; skipped: number };
/**
 * `rejected`: docs the security rules refused on their own (written one by one after their batch was denied); they
 * are dropped. `deferred`: rows of a batch whose every doc was refused (rules not deployed yet for that collection, or
 * the account denied): they stay in the outbox and are tried on the next run.
 */
export type PushResult = { rejected: number; deferred: { kind: OutboxKind; id: string }[] };

export interface RemoteStore {
  /**
   * Docs with syncedAt > since - PULL_OVERLAP_MS (reminders, occurrences) and > notesSince - PULL_OVERLAP_MS (notes,
   * categories), all pages; each cursor = max syncedAt seen (ms) in its collections, never below what was passed.
   */
  pull(uid: string, since: number, notesSince: number): Promise<PullResult>;
  /**
   * Writes the rows (≤ PUSH_BATCH_SIZE docs per batch, one collection per batch) with syncedAt = serverTimestamp();
   * resolves when acknowledged. A batch denied by the rules is retried doc by doc, skipping the docs denied on their
   * own; when every doc of the batch is denied, its rows are returned as `deferred`.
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
