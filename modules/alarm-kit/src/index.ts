import { Platform } from 'react-native';

import type { AlarmAction, AlarmAuthorization, NativeAlarm } from './AlarmKit.types';
import { getAlarmKitModule, type AlarmKitModule } from './AlarmKitModule';

export type { AlarmAction, AlarmAuthorization, NativeAlarm } from './AlarmKit.types';

/** Native module on iOS when present in the binary; null elsewhere (Android ships in Plan 2b, web never). */
function native(): AlarmKitModule | null {
  return Platform.OS === 'ios' ? getAlarmKitModule() : null;
}

/** Narrows one native queue entry to `AlarmAction`; anything malformed is dropped. */
export function toAlarmAction(raw: unknown): AlarmAction | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { key, occurrenceId, action, at } = raw as Record<string, unknown>;
  if (typeof key !== 'string' || key.length === 0) return null;
  if (typeof occurrenceId !== 'string' || occurrenceId.length === 0) return null;
  if (action !== 'snooze' && action !== 'stop') return null;
  if (typeof at !== 'number' || !Number.isFinite(at)) return null;
  return { key, occurrenceId, action, at };
}

/** True only on iOS 26+ where AlarmKit exists. */
export function isSupported(): boolean {
  return native()?.isSupported() ?? false;
}

export function getAuthorization(): AlarmAuthorization {
  return native()?.getAuthorization() ?? 'unsupported';
}

export async function requestAuthorization(): Promise<AlarmAuthorization> {
  const mod = native();
  return mod ? mod.requestAuthorization() : 'unsupported';
}

/** Makes the scheduled alarm set equal `alarms` (matched by occurrenceId). */
export async function sync(alarms: NativeAlarm[]): Promise<void> {
  await native()?.sync(alarms);
}

/**
 * Silences and removes the alarms of these occurrences, including one that is ringing now
 * (Done / Skip / Delete / stop repeating / dismiss). Queues no action and posts no notification.
 */
export async function stop(occurrenceIds: string[]): Promise<void> {
  if (occurrenceIds.length === 0) return;
  await native()?.stop(occurrenceIds);
}

export async function scheduledOccurrenceIds(): Promise<string[]> {
  return (await native()?.scheduledOccurrenceIds()) ?? [];
}

/** Returns and clears the actions queued natively (e.g. Snooze tapped while the app was killed). */
export async function drainActions(): Promise<AlarmAction[]> {
  const raw = (await native()?.drainActions()) ?? [];
  return raw.map(toAlarmAction).filter((a): a is AlarmAction => a !== null);
}

export function addActionListener(cb: (a: AlarmAction) => void): { remove(): void } {
  const mod = native();
  if (!mod) return { remove: () => undefined };
  return mod.addListener('onAlarmAction', (raw: unknown) => {
    const action = toAlarmAction(raw);
    if (action) cb(action);
  });
}
