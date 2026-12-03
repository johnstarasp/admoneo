import * as AlarmKit from '@modules/alarm-kit';
import type { AlarmAuthorization } from '@modules/alarm-kit';

import { analytics } from './analytics';

export type { AlarmAuthorization };

/** Current AlarmKit authorization ('unsupported' below iOS 26 and off iOS). */
export function getAlarmAuthorization(): AlarmAuthorization {
  return AlarmKit.getAuthorization();
}

/**
 * AlarmKit exists on this device (iOS 26+), whatever the permission. The UI offers Alarm / Both on
 * this, so a user who has not been asked yet still sees them (the composite scheduler's
 * `isAlarmSupported()` also excludes 'denied' and is what scheduling uses).
 */
export function isAlarmKitSupported(): boolean {
  return AlarmKit.isSupported();
}

/** What the UI shows: 'unsupported' whenever AlarmKit is missing, else the authorization. */
export function getAlarmAvailability(): AlarmAuthorization {
  return AlarmKit.isSupported() ? AlarmKit.getAuthorization() : 'unsupported';
}

/** Shows the system prompt only when the user has not been asked yet; otherwise returns the current state. */
export async function ensureAlarmPermission(): Promise<AlarmAuthorization> {
  const current = AlarmKit.getAuthorization();
  if (current !== 'notDetermined') return current;
  const result = await AlarmKit.requestAuthorization();
  if (result === 'authorized' || result === 'denied') analytics.event('alarm_permission', { result });
  return result;
}
