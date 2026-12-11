import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import type { RunningCountdown } from '@/domain/live-activity';

/**
 * The running Lock Screen countdown and the moments (`countdownKey`) the user dismissed — stopped in the app or
 * swiped away — which must not start again by themselves (kept across launches; past ones are dropped).
 */
export type CountdownState = { current: RunningCountdown | null; dismissed: readonly string[] };

const KEY = 'lockScreenCountdown.v1';
const EMPTY: CountdownState = { current: null, dismissed: [] };

const isRunning = (v: unknown): v is RunningCountdown => {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.activityId === 'string' &&
    typeof r.reminderId === 'string' &&
    typeof r.occurrenceId === 'string' &&
    typeof r.title === 'string' &&
    typeof r.fireAt === 'number' &&
    (r.origin === 'manual' || r.origin === 'auto')
  );
};

const parse = (raw: string | null): CountdownState => {
  if (raw === null) return EMPTY;
  try {
    const d = JSON.parse(raw) as Record<string, unknown>;
    const dismissed = Array.isArray(d.dismissed) ? d.dismissed.filter((k): k is string => typeof k === 'string') : [];
    // Up to 0.3.0 only the last swiped-away moment was kept, as `dismissedKey`.
    if (typeof d.dismissedKey === 'string' && !dismissed.includes(d.dismissedKey)) dismissed.push(d.dismissedKey);
    return { current: isRunning(d.current) ? d.current : null, dismissed };
  } catch {
    return EMPTY;
  }
};

let cache: CountdownState | null = null;
const listeners = new Set<() => void>();

export const getCountdownState = (): CountdownState => (cache ??= parse(Storage.getItemSync(KEY)));

export const setCountdownState = (patch: Partial<CountdownState>): void => {
  cache = { ...getCountdownState(), ...patch };
  Storage.setItemSync(KEY, JSON.stringify(cache));
  for (const l of [...listeners]) l();
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** The running countdown, re-rendering when it starts or ends. */
export const useRunningCountdown = (): RunningCountdown | null =>
  useSyncExternalStore(subscribe, getCountdownState, getCountdownState).current;

/** Tests: forget the in-memory copy so the next read goes to storage. */
export const resetCountdownStateCache = (): void => {
  cache = null;
};
