import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Current time, re-rendering on each `intervalMs` boundary of the wall clock (so a 60 s tick lands
 * on the minute) and when the app returns to the foreground, where timers may have been paused.
 */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      const t = Date.now();
      timer = setTimeout(tick, intervalMs - (t % intervalMs));
    };
    const tick = () => {
      setNow(Date.now());
      schedule();
    };
    schedule();
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      clearTimeout(timer);
      tick();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [intervalMs]);

  return now;
}
