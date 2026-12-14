/**
 * Jest mock for the native `AlarmKit` module. jest-expo returns these (wrapped in
 * jest.fn) from `requireNativeModule('AlarmKit')` on iOS and Android. Defaults model an
 * iOS 26 / Android 8+ device that has not been asked for permission yet. Actions may include
 * the Android-only 'done'.
 */
import type {
  AlarmAction,
  AlarmAuthorization,
  AlarmSyncOptions,
  AlertingAlarm,
  NativeAlarm,
} from '../src/AlarmKit.types';

export function isSupported(): boolean {
  return true;
}

export function getAuthorization(): AlarmAuthorization {
  return 'notDetermined';
}

export async function requestAuthorization(): Promise<AlarmAuthorization> {
  return 'authorized';
}

export async function sync(_alarms: NativeAlarm[], _options?: AlarmSyncOptions): Promise<void> {}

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

/** Android only. */
export async function openAlarmSettings(): Promise<boolean> {
  return true;
}

/** iOS only. */
export async function openAppNotificationSettings(): Promise<boolean> {
  return true;
}

/** iOS only: Done taps on the widget not applied yet. */
export function pendingWidgetDone(): unknown[] {
  return [];
}

/** iOS only. */
export function clearWidgetDone(_occurrenceIds: string[]): void {}

export function pendingSiriRequests(): unknown[] {
  return [];
}

export function clearSiriRequests(_ids: string[]): void {}
