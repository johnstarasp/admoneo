import { useEffect, useState } from 'react';

import { telemetry } from '@/services/telemetry';

import { subscribe } from './changes';

/**
 * Runs `load` on mount and again whenever app data changes. `data` is undefined only until the
 * first load resolves; later reloads keep showing the previous value (no spinner, no flicker).
 * `load` must be stable (wrap it in useCallback).
 */
export function useLiveQuery<T>(load: () => Promise<T>): { data: T | undefined } {
  const [data, setData] = useState<T | undefined>(undefined);

  useEffect(() => {
    let active = true;
    let latest = 0;
    const run = async () => {
      const ticket = ++latest;
      try {
        const value = await load();
        if (active && ticket === latest) setData(value);
      } catch (e) {
        // Database read boundary: keep the last good data and report.
        telemetry.captureException(e, { op: 'liveQuery.load' });
      }
    };
    void run();
    const unsubscribe = subscribe(() => void run());
    return () => {
      active = false;
      unsubscribe();
    };
  }, [load]);

  return { data };
}
