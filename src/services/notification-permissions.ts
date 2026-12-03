import * as Notifications from 'expo-notifications';

import { analytics } from './analytics';

export type NotificationPermission = 'granted' | 'denied' | 'undetermined';

function map(status: string): NotificationPermission {
  if (status === 'granted') return 'granted';
  return status === 'undetermined' ? 'undetermined' : 'denied';
}

export async function getNotificationPermission(): Promise<NotificationPermission> {
  return map((await Notifications.getPermissionsAsync()).status);
}

/** Prompts only when the user has not decided yet. */
export async function ensureNotificationPermission(): Promise<'granted' | 'denied'> {
  const current = await getNotificationPermission();
  if (current !== 'undetermined') return current;
  const result = map((await Notifications.requestPermissionsAsync()).status) === 'granted' ? 'granted' : 'denied';
  analytics.event('notification_permission', { result });
  return result;
}
