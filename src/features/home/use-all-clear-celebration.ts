import { useCallback, useEffect, useRef, useState } from 'react';

import { ALL_CLEAR_WINDOW_MS } from './components/constants';

/**
 * When to celebrate "All clear": today's open reminders drop from some to none while Home is focused, right after a
 * Done tapped on Home (`noteDone`). Never on opening the app with nothing left, nor for a delete or a new day.
 * `runKey` goes up by one per celebration (0 = none yet), so it runs once per transition.
 */
export const useAllClearCelebration = (openToday: number, isFocused: boolean) => {
  const [runKey, setRunKey] = useState(0);
  const lastDoneAt = useRef(Number.NEGATIVE_INFINITY);
  const previous = useRef(openToday);

  const noteDone = useCallback(() => {
    lastDoneAt.current = Date.now();
  }, []);

  useEffect(() => {
    const before = previous.current;
    previous.current = openToday;
    if (before > 0 && openToday === 0 && isFocused && Date.now() - lastDoneAt.current <= ALL_CLEAR_WINDOW_MS) {
      lastDoneAt.current = Number.NEGATIVE_INFINITY;
      setRunKey((k) => k + 1);
    }
  }, [openToday, isFocused]);

  return { runKey, noteDone };
};
