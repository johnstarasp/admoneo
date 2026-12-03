import * as Notifications from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';
import { AppState } from 'react-native';

import { ACTION_DONE, ACTION_SNOOZE } from './notification-scheduler';
import type { ReminderService } from './reminder-service';
import { telemetry } from './telemetry';

type ResponseLike = {
  actionIdentifier: string;
  notification: { request: { content: { data?: unknown } } };
};

export type ResponseOutcome = 'done' | 'snoozed' | 'opened' | 'ignored';

const PROCESSED_KEY = 'notifications.processedResponses.v1';
const MAX_KEYS = 50;

function occurrenceIdOf(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null;
  const id = (data as { occurrenceId?: unknown }).occurrenceId;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

function reminderIdOf(data: unknown): string | null {
  const occ = occurrenceIdOf(data);
  if (occ === null) return null;
  const explicit = (data as { reminderId?: unknown }).reminderId;
  if (typeof explicit === 'string' && explicit.length > 0) return explicit;
  const at = occ.lastIndexOf('@');
  return at > 0 ? occ.slice(0, at) : null;
}

export async function handleNotificationResponse(
  r: ResponseLike,
  service: ReminderService,
): Promise<ResponseOutcome> {
  const occurrenceId = occurrenceIdOf(r.notification.request.content.data);
  if (occurrenceId === null) return 'ignored';
  switch (r.actionIdentifier) {
    case ACTION_DONE:
      await service.markDone(occurrenceId);
      return 'done';
    case ACTION_SNOOZE:
      await service.snooze(occurrenceId);
      return 'snoozed';
    case Notifications.DEFAULT_ACTION_IDENTIFIER:
      return 'opened';
    default:
      return 'ignored';
  }
}

function readKeys(): string[] {
  try {
    const parsed: unknown = JSON.parse(Storage.getItemSync(PROCESSED_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

/** Marks the response processed; returns false if it already was. Synchronous, so it is race-free. */
function keyOf(r: Notifications.NotificationResponse): string {
  return `${r.notification.request.identifier}:${r.actionIdentifier}:${r.notification.date ?? ''}`;
}

/** Releases a claim so a later registration retries a failed response. */
function release(r: Notifications.NotificationResponse): void {
  const key = keyOf(r);
  Storage.setItemSync(PROCESSED_KEY, JSON.stringify(readKeys().filter((k) => k !== key)));
}

function claim(r: Notifications.NotificationResponse): boolean {
  const key = keyOf(r);
  const keys = readKeys();
  if (keys.includes(key)) return false;
  Storage.setItemSync(PROCESSED_KEY, JSON.stringify([...keys, key].slice(-MAX_KEYS)));
  return true;
}

export function registerNotificationResponses(
  service: ReminderService,
  onOpen: (reminderId: string) => void,
): () => void {
  const process = async (r: Notifications.NotificationResponse): Promise<void> => {
    if (!claim(r)) return;
    try {
      const outcome = await handleNotificationResponse(r, service);
      if (outcome === 'opened') {
        const reminderId = reminderIdOf(r.notification.request.content.data);
        if (reminderId !== null) onOpen(reminderId);
      }
    } catch (e) {
      telemetry.captureException(e, { op: 'notification.response' });
      release(r);
    }
  };

  const subscription = Notifications.addNotificationResponseReceivedListener((r) => void process(r));
  const last = Notifications.getLastNotificationResponse();
  if (last) void process(last);

  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      service.refresh().catch((e: unknown) => telemetry.captureException(e, { op: 'notification.refresh' }));
    }
  });

  return () => {
    subscription.remove();
    appState.remove();
  };
}
