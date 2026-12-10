import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

export type SyncPhase = 'off' | 'idle' | 'syncing' | 'error';
export type SyncState = { phase: SyncPhase; lastSyncAt: number | null };

/**
 * What sync remembers between launches: the account it last synced, its pull cursors (ms: `cursor` for reminders and
 * occurrences, `notesCursor` for notes and categories), and when that account's remote history was last pruned.
 */
export type SyncMeta = {
  uid: string | null;
  cursor: number;
  notesCursor: number;
  lastSyncAt: number | null;
  lastPruneAt: number | null;
};

const KEY = 'sync.v1';
export const EMPTY_SYNC_META: SyncMeta = { uid: null, cursor: 0, notesCursor: 0, lastSyncAt: null, lastPruneAt: null };

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

function parseMeta(raw: string | null): SyncMeta {
  if (raw === null) return EMPTY_SYNC_META;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return EMPTY_SYNC_META; // corrupt store -> start over (a full re-pull is safe under last-write-wins)
  }
  if (typeof data !== 'object' || data === null) return EMPTY_SYNC_META;
  const d = data as Record<string, unknown>;
  return {
    uid: typeof d.uid === 'string' ? d.uid : null,
    cursor: isNum(d.cursor) && d.cursor >= 0 ? d.cursor : 0,
    // Missing in meta saved before notes synced: their collections are then read from the start, once.
    notesCursor: isNum(d.notesCursor) && d.notesCursor >= 0 ? d.notesCursor : 0,
    lastSyncAt: isNum(d.lastSyncAt) ? d.lastSyncAt : null,
    lastPruneAt: isNum(d.lastPruneAt) ? d.lastPruneAt : null,
  };
}

export function loadSyncMeta(): SyncMeta {
  return parseMeta(Storage.getItemSync(KEY));
}

export function saveSyncMeta(meta: SyncMeta): void {
  Storage.setItemSync(KEY, JSON.stringify(meta));
}

let state: SyncState | null = null;

export function getSyncState(): SyncState {
  state ??= { phase: 'off', lastSyncAt: loadSyncMeta().lastSyncAt };
  return state;
}

export function setSyncState(patch: Partial<SyncState>): void {
  state = { ...getSyncState(), ...patch };
  for (const l of [...listeners]) l();
}

const listeners = new Set<() => void>();
function subscribeSyncState(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(subscribeSyncState, getSyncState, getSyncState);
}
