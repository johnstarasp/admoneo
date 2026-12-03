/**
 * Jest mock for the native `AlarmKit` module. jest-expo returns these (wrapped in
 * jest.fn) from `requireNativeModule('AlarmKit')`. Defaults model an iOS 26 device
 * that has not been asked for permission yet.
 */
import type { AlarmAction, AlarmAuthorization, AlertingAlarm, NativeAlarm } from '../src/AlarmKit.types';

export function isSupported(): boolean {
  return true;
}

export function getAuthorization(): AlarmAuthorization {
  return 'notDetermined';
}

export async function requestAuthorization(): Promise<AlarmAuthorization> {
  return 'authorized';
}

export async function sync(_alarms: NativeAlarm[]): Promise<void> {}

export async function stop(_occurrenceIds: string[]): Promise<void> {}

export async function scheduledOccurrenceIds(): Promise<string[]> {
  return [];
}

export async function drainActions(): Promise<AlarmAction[]> {
  return [];
}

export async function currentAlerting(): Promise<AlertingAlarm | null> {
  return null;
}
