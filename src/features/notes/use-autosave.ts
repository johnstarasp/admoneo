import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { AUTOSAVE_DELAY_MS } from './constants';

const UNSET = Symbol('unset');

/**
 * Saves `value` `delayMs` after its last change, never per keystroke. `flush()` saves a pending change at
 * once (and cancels the timer); so do the app going to the background and unmounting. The first non-null
 * value is taken as already stored: `null` means "not loaded yet" and is never saved.
 */
export const useAutosave = <T,>(
  value: T | null,
  save: (value: T) => Promise<void>,
  delayMs: number = AUTOSAVE_DELAY_MS,
): { flush: () => Promise<void> } => {
  const latest = useRef<T | typeof UNSET>(UNSET);
  const saved = useRef<T | typeof UNSET>(UNSET);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });

  const flush = useCallback(async () => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const next = latest.current;
    if (next === UNSET || Object.is(next, saved.current)) return;
    saved.current = next;
    await saveRef.current(next);
  }, []);

  useEffect(() => {
    if (value === null) return;
    latest.current = value;
    if (saved.current === UNSET) {
      saved.current = value;
      return;
    }
    if (Object.is(value, saved.current)) return;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), delayMs);
  }, [value, delayMs, flush]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') void flush();
    });
    return () => {
      sub.remove();
      void flush();
    };
  }, [flush]);

  return { flush };
};
