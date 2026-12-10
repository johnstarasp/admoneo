import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { AUTOSAVE_DELAY_MS } from './constants';

const UNSET = Symbol('unset');

/**
 * Saves `value` `delayMs` after its last change, never per keystroke. `flush()` saves a pending change at
 * once (and cancels the timer); so do the app going to the background and unmounting. `markSaved()` takes a
 * value loaded back from storage as saved. `flush()` rejects when
 * the save fails, and the text stays pending so it is tried again. The first non-null
 * value is taken as already stored: `null` means "not loaded yet" and is never saved.
 */
export const useAutosave = <T,>(
  value: T | null,
  save: (value: T) => Promise<void>,
  delayMs: number = AUTOSAVE_DELAY_MS,
): { flush: () => Promise<void>; markSaved: (value: T) => void; hasPending: () => boolean } => {
  const latest = useRef<T | typeof UNSET>(UNSET);
  const saved = useRef<T | typeof UNSET>(UNSET);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });

  const inflight = useRef<Promise<void> | null>(null);

  const flush = useCallback(async () => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    // A save already in flight: wait for it rather than return early. Its outcome decides what is still
    // pending (a failure restores `saved`, so the same text is retried below). Writes after that rely on
    // NoteService running them one at a time, in order.
    while (inflight.current) await inflight.current.catch(() => undefined);
    const next = latest.current;
    if (next === UNSET || Object.is(next, saved.current)) return;
    const previous = saved.current;
    saved.current = next;
    const run = saveRef.current(next);
    inflight.current = run;
    try {
      await run;
    } catch (e) {
      // Not stored: the next flush or timer tries again, and the caller hears of it (leave must not drop the note).
      if (Object.is(saved.current, next)) saved.current = previous;
      throw e;
    } finally {
      if (inflight.current === run) inflight.current = null;
    }
  }, []);
  /** For callers that cannot act on a failure (timer, background, unmount): the save already reported it. */
  const flushQuietly = useCallback(() => void flush().catch(() => undefined), [flush]);

  /** Takes `stored` as what is already saved (a value loaded back from storage): it is not written again. */
  const markSaved = useCallback((stored: T) => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    latest.current = stored;
    saved.current = stored;
  }, []);

  /** A change not stored yet: waiting for its timer, being saved, or typed since the last save. */
  const hasPending = useCallback(
    () => timer.current !== null || inflight.current !== null || !Object.is(latest.current, saved.current),
    [],
  );

  useEffect(() => {
    if (value === null) return;
    latest.current = value;
    if (saved.current === UNSET) {
      saved.current = value;
      return;
    }
    if (Object.is(value, saved.current)) return;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(flushQuietly, delayMs);
  }, [value, delayMs, flushQuietly]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') flushQuietly();
    });
    return () => {
      sub.remove();
      flushQuietly();
    };
  }, [flushQuietly]);

  return { flush, markSaved, hasPending };
};
