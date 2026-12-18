import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { telemetry } from '@/services/telemetry';

import { UNDO_MS } from './constants';

/**
 * One bulk action waiting behind the Undo bar. `hiddenIds` are rows a delayed delete hides until
 * `commit` runs; `undo` puts back what an action already changed.
 */
export type UndoEntry = {
  message: string;
  hiddenIds: ReadonlySet<string>;
  undo: () => void | Promise<void>;
  commit: () => void | Promise<void>;
};

const EMPTY: ReadonlySet<string> = new Set();
let current: UndoEntry | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

/**
 * Ids of deletes already committed (or committing). They stay hidden for the rest of the session: the loaded data
 * still holds them until the write and its reload finish, and a deleted row never comes back. A failed commit
 * shows them again.
 */
const gone = new Set<string>();
let hidden: ReadonlySet<string> = EMPTY;
const refreshHidden = () => {
  const next = new Set(gone);
  current?.hiddenIds.forEach((id) => next.add(id));
  hidden = next.size === 0 ? EMPTY : next;
};

const run = (op: () => void | Promise<void>, name: string, onError?: () => void) => {
  const fail = (e: unknown) => {
    telemetry.captureException(e, { op: name });
    onError?.();
  };
  try {
    Promise.resolve(op()).catch(fail);
  } catch (e: unknown) {
    fail(e);
  }
};

/** Takes the current entry off the bar without running anything. */
const take = (): UndoEntry | null => {
  const entry = current;
  if (timer) clearTimeout(timer);
  timer = null;
  current = null;
  return entry;
};

/** Runs the current entry's commit now (the bar goes). */
export const commitCurrent = (): void => {
  const entry = take();
  if (!entry) return;
  entry.hiddenIds.forEach((id) => gone.add(id));
  refreshHidden();
  emit();
  run(entry.commit, 'selection.commit', () => {
    entry.hiddenIds.forEach((id) => gone.delete(id));
    refreshHidden();
    emit();
  });
};

/** Runs the current entry's undo; its commit never runs. */
export const undoCurrent = (): void => {
  const entry = take();
  if (!entry) return;
  refreshHidden();
  emit();
  run(entry.undo, 'selection.undo');
};

/** Shows a new entry, committing the one on the bar first. It commits itself after UNDO_MS. */
export const showUndo = (entry: UndoEntry): void => {
  commitCurrent();
  current = entry;
  timer = setTimeout(commitCurrent, UNDO_MS);
  refreshHidden();
  emit();
};

export const getUndo = (): UndoEntry | null => current;

export const subscribeUndo = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const hiddenIds = (): ReadonlySet<string> => hidden;

/** Ids a pending or committed delete hides. */
export const useHiddenIds = (): ReadonlySet<string> => useSyncExternalStore(subscribeUndo, hiddenIds, hiddenIds);

/** The entry on the bar, or null. */
export const useUndoEntry = (): UndoEntry | null => useSyncExternalStore(subscribeUndo, getUndo, getUndo);

// A delete waiting behind the bar must not be lost when the app leaves the foreground.
AppState.addEventListener('change', (state) => {
  if (state === 'background') commitCurrent();
});
