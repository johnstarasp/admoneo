import * as Notifications from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';
import { AppState } from 'react-native';

import { noteNotificationOpen } from './alarm-open';
import { analytics } from './analytics';
import { ACTION_DONE, ACTION_SNOOZE } from './notification-scheduler';
import type { ReminderService } from './reminder-service';
import { telemetry } from './telemetry';

export type ResponseLike = {
  actionIdentifier: string;
  notification: { date?: number | null; request: { identifier: string; content: { data?: unknown } } };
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
      analytics.event('reminder_done', { source: 'notification' });
      return 'done';
    case ACTION_SNOOZE:
      await service.snooze(occurrenceId);
      analytics.event('reminder_snoozed', { source: 'notification' });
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

/** One key per user response, identical whichever path (listener, launch response, background task) sees it. */
function keyOf(r: ResponseLike): string {
  return `${r.notification.request.identifier}:${r.actionIdentifier}:${r.notification.date ?? ''}`;
}

/** Marks a response processed; returns false if it already was. Synchronous, so it is race-free. */
function claimKey(key: string): boolean {
  const keys = readKeys();
  if (keys.includes(key)) return false;
  Storage.setItemSync(PROCESSED_KEY, JSON.stringify([...keys, key].slice(-MAX_KEYS)));
  return true;
}

/** Releases a claim so a later path retries a failed response. */
function releaseKey(key: string): void {
  Storage.setItemSync(PROCESSED_KEY, JSON.stringify(readKeys().filter((k) => k !== key)));
}

const claim = (r: ResponseLike): boolean => claimKey(keyOf(r));
const isClaimed = (r: ResponseLike): boolean => readKeys().includes(keyOf(r));
const release = (r: ResponseLike): void => releaseKey(keyOf(r));

/**
 * Applies a response exactly once across every path that may see it (foreground listener, launch
 * response, Android background task). Returns 'duplicate' when another path already claimed it.
 * On failure the claim is released (so a later path retries) and the error is rethrown.
 */
export async function applyResponseOnce(
  r: ResponseLike,
  service: ReminderService,
): Promise<ResponseOutcome | 'duplicate'> {
  if (!claim(r)) return 'duplicate';
  try {
    return await handleNotificationResponse(r, service);
  } catch (e) {
    release(r);
    throw e;
  }
}

/**
 * `beforeRefresh` runs to completion before each foreground refresh (the native alarm action drain,
 * so a native snooze/stop is counted before a stale plan is applied). It must not throw. `resumed` is
 * true only when the app was in the background since it was last active (not for inactive→active
 * blips such as Control Center, Face ID or a system alert).
 */
export function registerNotificationResponses(
  service: ReminderService,
  onOpen: (reminderId: string) => void,
  beforeRefresh?: (ctx: { resumed: boolean }) => Promise<unknown>,
): () => void {
  const process = async (r: Notifications.NotificationResponse): Promise<void> => {
    // Before any await, so a notification open always wins over an alarm open, whichever runs first.
    if (r.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER && !isClaimed(r)) {
      noteNotificationOpen(Date.now());
    }
    try {
      const outcome = await applyResponseOnce(r, service);
      if (outcome === 'opened') {
        const reminderId = reminderIdOf(r.notification.request.content.data);
        if (reminderId !== null) onOpen(reminderId);
      }
    } catch (e) {
      telemetry.captureException(e, { op: 'notification.response' });
    }
  };

  const subscription = Notifications.addNotificationResponseReceivedListener((r) => void process(r));
  const last = Notifications.getLastNotificationResponse();
  if (last) void process(last);

  const refreshOnForeground = async (resumed: boolean): Promise<void> => {
    if (beforeRefresh) await beforeRefresh({ resumed });
    await service.refresh();
  };
  let wasBackground = false;
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'background') wasBackground = true;
    if (state === 'active') {
      const resumed = wasBackground;
      wasBackground = false;
      refreshOnForeground(resumed).catch((e: unknown) => telemetry.captureException(e, { op: 'notification.refresh' }));
    }
  });

  return () => {
    subscription.remove();
    appState.remove();
  };
}
