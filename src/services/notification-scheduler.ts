import { t } from 'i18next';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { PlannedAlert } from '@/domain/alert-plan';

import type { AlertScheduler } from './alert-scheduler';
import { telemetry } from './telemetry';

export const NOTIFICATION_CATEGORY = 'reminder';
export const ACTION_DONE = 'done';
export const ACTION_SNOOZE = 'snooze';
export const CHANNEL_ID = 'reminders';

/**
 * Done/Snooze buttons. With `opensAppToForeground: false` and the app killed:
 * iOS launches the app in the background and the response reaches the app's listener / last
 * response (best effort: if iOS ends that launch before JS applies it, the response is lost, since
 * expo-notifications keeps it only in memory). Snooze opens the app so the re-ring is scheduled.
 * Android: both stay in the background; the headless task in notification-task.ts applies them, and
 * queues any it fails to apply for the next launch.
 */
export function notificationActions(os: string): Notifications.NotificationAction[] {
  return [
    { identifier: ACTION_DONE, buttonTitle: t('notification.done'), options: { opensAppToForeground: false } },
    { identifier: ACTION_SNOOZE, buttonTitle: t('notification.snooze'), options: { opensAppToForeground: os === 'ios' } },
  ];
}

/** (Re)registers the channel name and category with button titles in the current language. */
export async function registerNotificationCategory(): Promise<void> {
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: t('notification.channelName'),
      importance: AndroidImportance.HIGH,
    });
  } catch (e) {
    telemetry.captureException(e, { op: 'notification.registerChannel' });
  }
  try {
    await Notifications.setNotificationCategoryAsync(NOTIFICATION_CATEGORY, notificationActions(Platform.OS));
  } catch (e) {
    telemetry.captureException(e, { op: 'notification.registerCategory' });
  }
}

async function setUp(): Promise<void> {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch (e) {
    telemetry.captureException(e, { op: 'notification.setUp' });
  }
  await registerNotificationCategory();
}

type ScheduledData = { fireAt?: unknown };

function isCurrent(existing: Notifications.NotificationRequest, a: PlannedAlert): boolean {
  const c = existing.content;
  const data = (c.data ?? {}) as ScheduledData;
  return data.fireAt === a.fireAt && c.title === a.title && (c.body ?? null) === a.body;
}

async function applyPlan(plan: PlannedAlert[]): Promise<void> {
  const byId = new Map(plan.map((a) => [a.id, a]));
  let existing: Notifications.NotificationRequest[];
  try {
    existing = await Notifications.getAllScheduledNotificationsAsync();
  } catch (e) {
    telemetry.captureException(e, { op: 'notification.list' });
    return;
  }

  const kept = new Set<string>();
  for (const req of existing) {
    const wanted = byId.get(req.identifier);
    if (wanted && isCurrent(req, wanted)) {
      kept.add(req.identifier);
      continue;
    }
    try {
      await Notifications.cancelScheduledNotificationAsync(req.identifier);
    } catch (e) {
      telemetry.captureException(e, { op: 'notification.cancel' });
    }
  }

  for (const a of plan) {
    if (kept.has(a.id)) continue;
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: a.id,
        content: {
          title: a.title,
          body: a.body ?? undefined,
          categoryIdentifier: NOTIFICATION_CATEGORY,
          data: { occurrenceId: a.id, reminderId: a.reminderId, fireAt: a.fireAt },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: a.fireAt, channelId: CHANNEL_ID },
      });
    } catch (e) {
      telemetry.captureException(e, { op: 'notification.schedule' });
    }
  }
}

function occurrenceIdOf(n: Notifications.Notification): string | null {
  const data: unknown = n.request.content.data;
  if (typeof data !== 'object' || data === null) return null;
  const id = (data as { occurrenceId?: unknown }).occurrenceId;
  return typeof id === 'string' ? id : null;
}

async function listPresented(): Promise<Notifications.Notification[]> {
  try {
    return await Notifications.getPresentedNotificationsAsync();
  } catch (e) {
    telemetry.captureException(e, { op: 'notification.presented' });
    return [];
  }
}

/** Dismisses the presented banners of the given occurrences; anything else (incl. foreign) is untouched. */
async function dismissOccurrences(ids: ReadonlySet<string>): Promise<void> {
  if (ids.size === 0) return;
  for (const n of await listPresented()) {
    const occ = occurrenceIdOf(n);
    if (occ === null || !ids.has(occ)) continue;
    try {
      await Notifications.dismissNotificationAsync(n.request.identifier);
    } catch (e) {
      telemetry.captureException(e, { op: 'notification.dismiss' });
    }
  }
}

export function createNotificationScheduler(): AlertScheduler {
  const ready = setUp();
  return {
    isAlarmSupported: () => false,
    async presentedOccurrenceIds() {
      await ready;
      return (await listPresented()).map(occurrenceIdOf).filter((id): id is string => id !== null);
    },
    async apply(plan, dismissIds) {
      await ready;
      await applyPlan(plan);
      await dismissOccurrences(dismissIds);
    },
  };
}
