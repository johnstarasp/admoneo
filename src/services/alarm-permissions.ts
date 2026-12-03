import * as AlarmKit from '@modules/alarm-kit';
import type { AlarmAuthorization } from '@modules/alarm-kit';

export type { AlarmAuthorization };

/** Current AlarmKit authorization ('unsupported' below iOS 26 and off iOS). */
export function getAlarmAuthorization(): AlarmAuthorization {
  return AlarmKit.getAuthorization();
}

/** Shows the system prompt only when the user has not been asked yet; otherwise returns the current state. */
export async function ensureAlarmPermission(): Promise<AlarmAuthorization> {
  const current = AlarmKit.getAuthorization();
  return current === 'notDetermined' ? AlarmKit.requestAuthorization() : current;
}
