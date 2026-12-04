import Storage from 'expo-sqlite/kv-store';

import { subscribe as subscribeToLocalChanges } from '@/data/changes';
import type { AuthService, DeleteResult } from '@/services/auth/auth-service';

import type { RemoteStore } from './remote-store';
import type { SyncEngine } from './sync-engine';

/** Set while an account deletion is running, so a kill mid-way is repaired on the next launch. */
const DELETING_KEY = 'account.deleting';

/** When the app returns from the background (not for inactive blips such as Control Center). */
export type ResumeSource = { onResume(listener: () => void): () => void };

type LifecycleDeps = { engine: SyncEngine; auth: AuthService; appState: ResumeSource };

/**
 * A deletion that was interrupted (app killed) may have left the backup partly wiped while the user is
 * still signed in: re-upload everything. Without a user there is nothing to repair.
 */
async function recoverInterruptedDeletion(engine: SyncEngine, auth: AuthService): Promise<void> {
  if (auth.uid() !== null) {
    engine.reset(); // a uid reset re-queues every local row
    await engine.syncNow();
  }
  Storage.removeItemSync(DELETING_KEY);
}

/**
 * Runs sync when it should: on start and on every resume while signed in, after sign-in, and ~2 s after
 * local changes. Sign-out forgets the account (local data stays). Returns the cleanup. Never throws:
 * the engine reports its own failures.
 */
export function startSyncLifecycle({ engine, auth, appState }: LifecycleDeps): () => void {
  let uid = auth.uid();
  // currentUser may still be null at launch: choose repair vs clear only once auth has reported.
  let recoveryPending = Storage.getItemSync(DELETING_KEY) !== null;

  const unsubscribeAuth = auth.subscribe(() => {
    const next = auth.uid();
    if (recoveryPending) {
      recoveryPending = false;
      uid = next;
      void recoverInterruptedDeletion(engine, auth);
      return;
    }
    if (next === uid) return;
    const previous = uid;
    uid = next;
    if (next !== null) void engine.syncNow();
    else if (previous !== null) engine.reset();
  });
  const unsubscribeResume = appState.onResume(() => {
    if (auth.uid() !== null) void engine.syncNow();
  });
  const unsubscribeChanges = subscribeToLocalChanges(() => {
    if (auth.uid() !== null) engine.schedulePush();
  });

  if (!recoveryPending && uid !== null) void engine.syncNow();

  return () => {
    unsubscribeAuth();
    unsubscribeResume();
    unsubscribeChanges();
  };
}

/**
 * Deletes the account and its backup. A failure part-way may have wiped the backup while the user stays
 * signed in, so a re-sync re-uploads it; the flag lets the next launch finish that if the app dies first.
 */
export async function deleteAccountSafely({
  auth,
  engine,
  remote,
}: {
  auth: AuthService;
  engine: SyncEngine;
  remote: RemoteStore;
}): Promise<DeleteResult> {
  Storage.setItemSync(DELETING_KEY, '1');
  // No push or pull may race the backup wipe (a resume after the re-auth sheet, a pending debounce).
  await engine.suspend();
  try {
    const result = await auth.deleteAccount(remote);
    if (result === 'deleted') {
      engine.reset();
      engine.resume();
    } else if (result === 'failed') {
      engine.reset();
      engine.resume();
      await engine.syncNow();
    } else {
      engine.resume();
    }
    return result;
  } finally {
    engine.resume(); // also when deleteAccount threw
    Storage.removeItemSync(DELETING_KEY);
  }
}
