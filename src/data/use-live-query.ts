import { useEffect, useState } from 'react';

import { telemetry } from '@/services/telemetry';

import { subscribe } from './changes';

/**
 * Runs `load` on mount and again whenever app data changes. `data` is undefined only until the
 * first load resolves; later reloads keep showing the previous value (no spinner, no flicker).
 * `error` is the latest load's failure (null once a load succeeds), so a screen whose first load
 * failed can stop waiting. `load` must be stable (wrap it in useCallback).
 */
export function useLiveQuery<T>(load: () => Promise<T>): { data: T | undefined; error: unknown } {
  const [state, setState] = useState<{ data: T | undefined; error: unknown }>({ data: undefined, error: null });

  useEffect(() => {
    let active = true;
    let latest = 0;
    const run = async () => {
      const ticket = ++latest;
      try {
        const value = await load();
        if (active && ticket === latest) setState({ data: value, error: null });
      } catch (e) {
        // Database read boundary: keep the last good data and report.
        telemetry.captureException(e, { op: 'liveQuery.load' });
        if (active && ticket === latest) setState((s) => ({ data: s.data, error: e }));
      }
    };
    void run();
    const unsubscribe = subscribe(() => void run());
    return () => {
      active = false;
      unsubscribe();
    };
  }, [load]);

  return state;
}
