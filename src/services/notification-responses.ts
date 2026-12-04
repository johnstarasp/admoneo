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
const QUEUED_KEY = 'notifications.queuedResponses.v1';
const MAX_QUEUED = 20;
/** A queued response older than this is stale (the user has moved on); it is dropped, not replayed. */
const QUEUE_TTL_MS = 24 * 60 * 60 * 1000;
/** Launch attempts per queued response before it is dropped (a response that always fails). */
const MAX_ATTEMPTS = 3;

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

/**
 * A response as JS listeners see it. The Android background task gets the raw native bundle instead,
 * where a local notification's data is a JSON string (`content.dataString`) that only expo-notifications'
 * listener path parses; this parses it the same way. Returns null for anything that isn't a response.
 */
export function toResponseLike(raw: unknown): ResponseLike | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as { actionIdentifier?: unknown; notification?: { date?: unknown; request?: unknown } | null };
  const request = r.notification?.request as
    | { identifier?: unknown; content?: { data?: unknown; dataString?: unknown } | null }
    | undefined;
  if (typeof r.actionIdentifier !== 'string' || typeof request?.identifier !== 'string') return null;
  let data = request.content?.data;
  const dataString = request.content?.dataString;
  if (occurrenceIdOf(data) === null && typeof dataString === 'string') {
    try {
      data = JSON.parse(dataString);
    } catch {
      // keep `data` as it was
    }
  }
  const date = r.notification?.date;
  return {
    actionIdentifier: r.actionIdentifier,
    notification: {
      date: typeof date === 'number' ? date : null,
      request: { identifier: request.identifier, content: { data } },
    },
  };
}

/** `at`: when the user tapped, if applied later (a queued replay), so a snooze re-rings from the tap. */
export async function handleNotificationResponse(
  r: ResponseLike,
  service: ReminderService,
  opts: { at?: number } = {},
): Promise<ResponseOutcome> {
  const occurrenceId = occurrenceIdOf(r.notification.request.content.data);
  if (occurrenceId === null) return 'ignored';
  switch (r.actionIdentifier) {
    case ACTION_DONE:
      await service.markDone(occurrenceId);
      analytics.event('reminder_done', { source: 'notification' });
      return 'done';
    case ACTION_SNOOZE:
      if (opts.at === undefined) await service.snooze(occurrenceId);
      else await service.snooze(occurrenceId, { at: opts.at });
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

/** Only what applying needs: ids and the action, never the notification's (user-written) text. */
function minimal(r: ResponseLike): ResponseLike {
  const data = r.notification.request.content.data;
  return {
    actionIdentifier: r.actionIdentifier,
    notification: {
      date: r.notification.date ?? null,
      request: {
        identifier: r.notification.request.identifier,
        content: { data: { occurrenceId: occurrenceIdOf(data), reminderId: reminderIdOf(data) } },
      },
    },
  };
}

type QueuedResponse = { response: ResponseLike; at: number; attempts: number };

function readQueue(): QueuedResponse[] {
  try {
    const parsed: unknown = JSON.parse(Storage.getItemSync(QUEUED_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    const queue: QueuedResponse[] = [];
    for (const item of parsed as unknown[]) {
      if (typeof item !== 'object' || item === null) continue;
      const q = item as { response?: unknown; at?: unknown; attempts?: unknown };
      const response = toResponseLike(q.response);
      if (response === null || typeof q.at !== 'number' || typeof q.attempts !== 'number') continue;
      queue.push({ response, at: q.at, attempts: q.attempts });
    }
    return queue;
  } catch {
    return [];
  }
}

function writeQueue(queue: QueuedResponse[]): void {
  Storage.setItemSync(QUEUED_KEY, JSON.stringify(queue.slice(-MAX_QUEUED)));
}

/** Replaces (or, with null, removes) the queued entry for this response's key. */
function updateQueued(key: string, entry: QueuedResponse | null): void {
  const rest = readQueue().filter((q) => keyOf(q.response) !== key);
  writeQueue(entry === null ? rest : [...rest, entry]);
}

/**
 * Persists a response a background path could not apply (e.g. the headless task failed), so the next
 * launch applies it even when the OS no longer has it as the last response. `at` is the tap time.
 */
export function queueResponse(r: ResponseLike, at: number = Date.now()): void {
  updateQueued(keyOf(r), { response: minimal(r), at, attempts: 0 });
}

/**
 * Applies queued responses exactly once (shared claim keys), each removed only once it is settled:
 * applied, a duplicate, older than 24 h, or failed on its last allowed attempt. A failure otherwise
 * stays queued for the next launch. A Snooze re-rings from the original tap, not from now.
 */
export async function applyQueuedResponses(service: ReminderService, now: number = Date.now()): Promise<void> {
  for (const entry of readQueue()) {
    const key = keyOf(entry.response);
    if (now - entry.at > QUEUE_TTL_MS) {
      updateQueued(key, null);
      continue;
    }
    try {
      await applyResponseOnce(entry.response, service, { at: entry.at });
      updateQueued(key, null);
    } catch (e) {
      const attempts = entry.attempts + 1;
      updateQueued(key, attempts >= MAX_ATTEMPTS ? null : { ...entry, attempts });
      telemetry.captureException(e, { op: 'notification.queuedResponse' });
    }
  }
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
  opts: { at?: number } = {},
): Promise<ResponseOutcome | 'duplicate'> {
  if (!claim(r)) return 'duplicate';
  try {
    const outcome = await handleNotificationResponse(r, service, opts);
    // Nothing was applied (no occurrence in it): leave it to a path that may see it whole.
    if (outcome === 'ignored') release(r);
    return outcome;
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
  // Responses a background path persisted because it could not apply them (see queueResponse).
  applyQueuedResponses(service).catch((e: unknown) => telemetry.captureException(e, { op: 'notification.queued' }));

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
