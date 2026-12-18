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

const run = (op: () => void | Promise<void>, name: string) => {
  try {
    Promise.resolve(op()).catch((e: unknown) => telemetry.captureException(e, { op: name }));
  } catch (e: unknown) {
    telemetry.captureException(e, { op: name });
  }
};

/** Takes the current entry off the bar without running anything. */
const take = (): UndoEntry | null => {
  const entry = current;
  if (timer) clearTimeout(timer);
  timer = null;
  current = null;
  if (entry) emit();
  return entry;
};

/** Runs the current entry's commit now (the bar goes). */
export const commitCurrent = (): void => {
  const entry = take();
  if (entry) run(entry.commit, 'selection.commit');
};

/** Runs the current entry's undo; its commit never runs. */
export const undoCurrent = (): void => {
  const entry = take();
  if (entry) run(entry.undo, 'selection.undo');
};

/** Shows a new entry, committing the one on the bar first. It commits itself after UNDO_MS. */
export const showUndo = (entry: UndoEntry): void => {
  commitCurrent();
  current = entry;
  timer = setTimeout(commitCurrent, UNDO_MS);
  emit();
};

export const getUndo = (): UndoEntry | null => current;

export const subscribeUndo = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const hiddenIds = (): ReadonlySet<string> => current?.hiddenIds ?? EMPTY;

/** Ids a pending delete hides (empty when the bar shows nothing). */
export const useHiddenIds = (): ReadonlySet<string> => useSyncExternalStore(subscribeUndo, hiddenIds, hiddenIds);

/** The entry on the bar, or null. */
export const useUndoEntry = (): UndoEntry | null => useSyncExternalStore(subscribeUndo, getUndo, getUndo);

// A delete waiting behind the bar must not be lost when the app leaves the foreground.
AppState.addEventListener('change', (state) => {
  if (state === 'background') commitCurrent();
});
