import * as AlarmKit from '@modules/alarm-kit';
import type { AlarmAction, AlertingAlarm } from '@modules/alarm-kit';
import Storage from 'expo-sqlite/kv-store';
import { AppState, Platform } from 'react-native';

import type { ReminderService } from './reminder-service';
import { telemetry } from './telemetry';

/**
 * Spec §7.1: tapping a ringing alarm opens the app on that reminder with Done ready.
 *
 * AlarmKit opens the app without saying which alarm was tapped (`appEntityIdentifier` on
 * `AlarmConfiguration` is iOS 27+ only), so on every open (start and each foreground, after the
 * native action drain) we infer it:
 *  1. an alarm ringing right now (`AlarmKit.currentAlerting()`, AlarmKit state `.alerting`), else
 *  2. a Stop tapped on an alarm in the last 2 minutes (drained `stop` actions): tapping the alarm
 *     UI/Live Activity, or Stop and then opening the app.
 * Each ring navigates at most once (keys persisted), never on Android, and a notification tap that
 * just opened the app wins. The route carries the occurrence (`?focus=done&occurrence=<id>`), and
 * nothing happens if that occurrence is no longer pending. The caller runs this on a cold start and
 * on a resume from the background only (not on inactive→active blips such as Control Center).
 */

/** A Stop this recent still counts as "opened from the alarm". */
export const RECENT_STOP_MS = 120_000;
/** A notification tap this recent owns the navigation. */
export const NOTIFICATION_WINS_MS = 10_000;

export type AlarmOpenTarget = { reminderId: string; occurrenceId: string; key: string };
/** One navigation already made: its key, the occurrence, and when it happened (epoch ms). */
export type HandledOpen = { key: string; occurrenceId: string; at: number };

export type AlarmOpenInput = {
  platform: string;
  now: number;
  alerting: AlertingAlarm | null;
  /** Drained Stop actions (any age; filtered here). */
  stops: readonly AlarmAction[];
  handled: readonly HandledOpen[];
  /** When a notification tap last opened a reminder, if ever. */
  notificationOpenedAt: number | null;
};

/** Occurrence ids are `<reminderId>@<epochMs>`. */
export function reminderIdOfOccurrence(occurrenceId: string): string | null {
  const at = occurrenceId.lastIndexOf('@');
  return at > 0 ? occurrenceId.slice(0, at) : null;
}

/** Pure: where (if anywhere) opening the app now should go because of an alarm. */
export function decideAlarmOpen(input: AlarmOpenInput): AlarmOpenTarget | null {
  const { platform, now, alerting, stops, handled, notificationOpenedAt } = input;
  if (platform !== 'ios') return null;
  if (notificationOpenedAt !== null && now - notificationOpenedAt < NOTIFICATION_WINS_MS) return null;
  const done = new Set(handled.map((h) => h.key));

  if (alerting) {
    // One ring = one occurrence at one fire time (a snooze moves fireAt, so its re-ring is new).
    const key = `ring:${alerting.occurrenceId}:${alerting.fireAt}`;
    if (!done.has(key)) return { reminderId: alerting.reminderId, occurrenceId: alerting.occurrenceId, key };
  }

  const recent = stops
    .filter((s) => s.action === 'stop' && now - s.at <= RECENT_STOP_MS && s.at <= now + RECENT_STOP_MS)
    .sort((a, b) => b.at - a.at);
  for (const stop of recent) {
    const key = `stop:${stop.key}`;
    if (done.has(key)) continue;
    // Already opened for this occurrence's ring (while it was ringing, however long ago), or for
    // anything about it just before the stop: same event.
    const ringPrefix = `ring:${stop.occurrenceId}:`;
    if (handled.some((h) => h.key.startsWith(ringPrefix))) continue;
    if (handled.some((h) => h.occurrenceId === stop.occurrenceId && h.at >= stop.at - RECENT_STOP_MS)) continue;
    const reminderId = reminderIdOfOccurrence(stop.occurrenceId);
    if (reminderId !== null) return { reminderId, occurrenceId: stop.occurrenceId, key };
  }
  return null;
}

// ---- state (runtime) ----

const HANDLED_KEY = 'alarm.openedFromAlarm.v1';
const MAX_HANDLED = 20;
const MAX_STOPS = 20;

let stops: AlarmAction[] = [];
let notificationOpenedAt: number | null = null;

/** Called by the alarm action drain for every Stop it sees. */
export function noteAlarmStops(actions: readonly AlarmAction[]): void {
  const fresh = actions.filter((a) => a.action === 'stop' && !stops.some((s) => s.key === a.key));
  if (fresh.length > 0) stops = [...stops, ...fresh].slice(-MAX_STOPS);
}

/** Called when a notification tap opens a reminder. */
export function noteNotificationOpen(now: number): void {
  notificationOpenedAt = now;
}

function readHandled(): HandledOpen[] {
  try {
    const parsed: unknown = JSON.parse(Storage.getItemSync(HANDLED_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (h): h is HandledOpen =>
        typeof h === 'object' &&
        h !== null &&
        typeof (h as HandledOpen).key === 'string' &&
        typeof (h as HandledOpen).occurrenceId === 'string' &&
        typeof (h as HandledOpen).at === 'number',
    );
  } catch {
    return [];
  }
}

function writeHandled(handled: HandledOpen[]): void {
  Storage.setItemSync(HANDLED_KEY, JSON.stringify(handled.slice(-MAX_HANDLED)));
}

/** Where to go: the reminder's detail with the alarm's occurrence highlighted. */
export type AlarmOpenNavigation =
  | { kind: 'none' }
  | { kind: 'push'; href: { pathname: '/reminder/[id]'; params: { id: string; focus: 'done'; occurrence: string } } }
  | { kind: 'setParams'; params: { focus: 'done'; occurrence: string } };

/**
 * Pure: never stacks a second copy of the reminder and never discards unsaved edits. On any add/edit
 * form → stay put (the alarm can still be handled from the alarm UI); already on the reminder →
 * update its params in place; anywhere else → push it.
 */
export function alarmOpenNavigation(pathname: string, target: AlarmOpenTarget): AlarmOpenNavigation {
  const params = { focus: 'done', occurrence: target.occurrenceId } as const;
  const href = { pathname: '/reminder/[id]', params: { id: target.reminderId, ...params } } as const;
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    // keep the raw pathname
  }
  if (path === '/reminder/new' || path.endsWith('/edit')) return { kind: 'none' };
  if (path === `/reminder/${target.reminderId}`) return { kind: 'setParams', params };
  return { kind: 'push', href };
}

/** The alarm's occurrence still exists and is pending (not done/skipped, reminder not deleted). */
export async function occurrenceStillPending(service: ReminderService, target: AlarmOpenTarget): Promise<boolean> {
  const reminder = await service.get(target.reminderId);
  if (!reminder) return false;
  const occurrences = await service.loadReminderOccurrences(target.reminderId);
  return occurrences.some((o) => o.id === target.occurrenceId && o.status === 'pending');
}

/** The reminder an alarm open navigated to in the last few seconds, so a racing notification tap does not push it twice. */
export function recentlyOpenedFromAlarm(reminderId: string, now: number): boolean {
  return readHandled().some((h) => reminderIdOfOccurrence(h.occurrenceId) === reminderId && now - h.at < NOTIFICATION_WINS_MS);
}

/**
 * Opens the reminder of a ringing / just-stopped alarm, at most once per ring. Never throws.
 * Skipped while the app is in the background (an intent may launch it there).
 */
export async function openFromAlarm(
  navigate: (target: AlarmOpenTarget) => void,
  isPending: (target: AlarmOpenTarget) => Promise<boolean>,
  clock: () => number = Date.now,
): Promise<AlarmOpenTarget | null> {
  if (Platform.OS !== 'ios' || AppState.currentState === 'background') return null;
  try {
    const alerting = await AlarmKit.currentAlerting();
    // Decide and claim synchronously after the await, so overlapping calls cannot both navigate.
    const now = clock();
    const handled = readHandled();
    const target = decideAlarmOpen({ platform: Platform.OS, now, alerting, stops, handled, notificationOpenedAt });
    if (!target) return null;
    writeHandled([...handled, { key: target.key, occurrenceId: target.occurrenceId, at: now }]);
    // Claimed first so an overlapping call cannot also navigate; a settled occurrence stays claimed.
    if (!(await isPending(target))) return null;
    navigate(target);
    return target;
  } catch (e) {
    telemetry.captureException(e, { op: 'alarm.open' });
    return null;
  }
}

/** Test-only: forgets in-memory state. */
export function resetAlarmOpenForTests(): void {
  stops = [];
  notificationOpenedAt = null;
}
