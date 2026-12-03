import { Platform } from 'react-native';

import type { AlarmAction, AlarmAuthorization, NativeAlarm } from './AlarmKit.types';
import { getAlarmKitModule, type AlarmKitModule } from './AlarmKitModule';

export type { AlarmAction, AlarmAuthorization, NativeAlarm } from './AlarmKit.types';

/** Native module on iOS; null elsewhere (Android ships in Plan 2b, web never). */
function native(): AlarmKitModule | null {
  return Platform.OS === 'ios' ? getAlarmKitModule() : null;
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

export async function scheduledOccurrenceIds(): Promise<string[]> {
  return (await native()?.scheduledOccurrenceIds()) ?? [];
}

/** Returns and clears the actions queued natively (e.g. Snooze tapped while the app was killed). */
export async function drainActions(): Promise<AlarmAction[]> {
  return (await native()?.drainActions()) ?? [];
}

export function addActionListener(cb: (a: AlarmAction) => void): { remove(): void } {
  const mod = native();
  if (!mod) return { remove: () => undefined };
  return mod.addListener('onAlarmAction', cb);
}
