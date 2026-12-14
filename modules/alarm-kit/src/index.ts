import { Platform } from 'react-native';

import type {
  AlarmAction,
  AlarmAuthorization,
  AlarmSyncOptions,
  AlertingAlarm,
  NativeAlarm,
  SiriRequest,
  WidgetDoneTap,
} from './AlarmKit.types';
import { getAlarmKitModule, type AlarmKitModule } from './AlarmKitModule';

export type {
  AlarmAction,
  AlarmAuthorization,
  AlarmColors,
  AlarmLabels,
  AlarmSyncOptions,
  AlertingAlarm,
  NativeAlarm,
  SiriRequest,
  SiriRequestKind,
  WidgetDoneTap,
} from './AlarmKit.types';

/**
 * The native module on iOS and Android when present in the binary; null on web (never looked up)
 * and in binaries without it (Expo Go, a build from before the module), which then fall back to
 * notifications.
 */
function native(): AlarmKitModule | null {
  return Platform.OS === 'ios' || Platform.OS === 'android' ? getAlarmKitModule() : null;
}

/** Narrows one native queue entry to `AlarmAction`; anything malformed is dropped. */
export function toAlarmAction(raw: unknown): AlarmAction | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { key, occurrenceId, action, at } = raw as Record<string, unknown>;
  if (typeof key !== 'string' || key.length === 0) return null;
  if (typeof occurrenceId !== 'string' || occurrenceId.length === 0) return null;
  if (action !== 'snooze' && action !== 'stop' && action !== 'done') return null;
  if (typeof at !== 'number' || !Number.isFinite(at)) return null;
  return { key, occurrenceId, action, at };
}

/** Narrows the native `currentAlerting` payload; anything malformed is treated as "nothing ringing". */
export function toAlertingAlarm(raw: unknown): AlertingAlarm | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { occurrenceId, reminderId, fireAt } = raw as Record<string, unknown>;
  if (typeof occurrenceId !== 'string' || occurrenceId.length === 0) return null;
  if (typeof reminderId !== 'string' || reminderId.length === 0) return null;
  if (typeof fireAt !== 'number' || !Number.isFinite(fireAt)) return null;
  return { occurrenceId, reminderId, fireAt };
}

/** True on iOS 26+ (AlarmKit) and Android 8+ (API 26, exact alarms + full-screen alarm). */
export function isSupported(): boolean {
  return native()?.isSupported() ?? false;
}

export function getAuthorization(): AlarmAuthorization {
  return native()?.getAuthorization() ?? 'unsupported';
}

/**
 * iOS: the AlarmKit prompt. Android: asks POST_NOTIFICATIONS (API 33+) through Expo's permission
 * service, the same one expo-notifications uses, when it was never asked; then returns the current
 * state, which is 'denied' while exact alarms or full-screen intents are off (no prompt exists for
 * those: the app deep-links to their Settings screens).
 */
export async function requestAuthorization(): Promise<AlarmAuthorization> {
  const mod = native();
  return mod ? mod.requestAuthorization() : 'unsupported';
}

/**
 * Makes the scheduled alarm set equal `alarms` (matched by occurrenceId). `options` localizes the
 * Android alarm notification channel; it is never sent to iOS, whose `sync` takes one argument.
 */
export async function sync(alarms: NativeAlarm[], options?: AlarmSyncOptions): Promise<void> {
  const mod = native();
  if (!mod) return;
  if (Platform.OS === 'android' && options) await mod.sync(alarms, options);
  else await mod.sync(alarms);
}

/**
 * Silences and removes the alarms of these occurrences, including one that is ringing now
 * (Done / Skip / Delete / stop repeating / dismiss). Queues no action and posts no notification.
 */
export async function stop(occurrenceIds: string[]): Promise<void> {
  if (occurrenceIds.length === 0) return;
  await native()?.stop(occurrenceIds);
}

export async function scheduledOccurrenceIds(): Promise<string[]> {
  return (await native()?.scheduledOccurrenceIds()) ?? [];
}

/** The alarm ringing right now, or null (none ringing, not iOS 26+, or the module is missing). */
export async function currentAlerting(): Promise<AlertingAlarm | null> {
  // iOS only: the Android module has no `currentAlerting` (its alarm screen offers Done itself).
  const mod = Platform.OS === 'ios' ? native() : null;
  return mod ? toAlertingAlarm(await mod.currentAlerting()) : null;
}

/**
 * Android only: opens the system screen for whatever keeps alarms off (exact alarms, full-screen
 * alarms, notifications or the alarm channel). Resolves false when nothing was opened (not
 * Android, no module), so the caller can open the app's settings instead.
 */
export async function openAlarmSettings(): Promise<boolean> {
  const mod = Platform.OS === 'android' ? native() : null;
  return mod ? mod.openAlarmSettings() : false;
}

/**
 * iOS only: opens this app's page in Settings → Notifications (`openNotificationSettingsURLString`;
 * `Linking.openSettings` lands on the Settings root on iOS 26). Resolves false when nothing was
 * opened (not iOS, no module, or a binary built before this function), so the caller can fall back.
 */
export async function openAppNotificationSettings(): Promise<boolean> {
  const mod = Platform.OS === 'ios' ? native() : null;
  return typeof mod?.openAppNotificationSettings === 'function' ? mod.openAppNotificationSettings() : false;
}

/** Returns and clears the actions queued natively (e.g. Snooze tapped while the app was killed). */
export async function drainActions(): Promise<AlarmAction[]> {
  const raw = (await native()?.drainActions()) ?? [];
  return raw.map(toAlarmAction).filter((a): a is AlarmAction => a !== null);
}

export function addActionListener(cb: (a: AlarmAction) => void): { remove(): void } {
  const mod = native();
  if (!mod) return { remove: () => undefined };
  return mod.addListener('onAlarmAction', (raw: unknown) => {
    const action = toAlarmAction(raw);
    if (action) cb(action);
  });
}

/** Narrows one native widget-done entry; anything malformed is dropped. */
export function toWidgetDoneTap(raw: unknown): WidgetDoneTap | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { occurrenceId, at } = raw as Record<string, unknown>;
  if (typeof occurrenceId !== 'string' || occurrenceId.length === 0) return null;
  if (typeof at !== 'number' || !Number.isFinite(at)) return null;
  return { occurrenceId, at };
}

/**
 * iOS: the Done taps on the widget the app has not applied yet, oldest first. Native has already cancelled their
 * notifications and alarms. Not cleared by reading: call `clearWidgetDone` once each is applied. Synchronous (one
 * App Group read), so the alert plan can leave them out before anything is scheduled again.
 */
export function pendingWidgetDone(): WidgetDoneTap[] {
  const mod = Platform.OS === 'ios' ? native() : null;
  if (typeof mod?.pendingWidgetDone !== 'function') return [];
  return mod.pendingWidgetDone().map(toWidgetDoneTap).filter((d): d is WidgetDoneTap => d !== null);
}

/** iOS: forgets Done taps on the widget that have been applied. */
export function clearWidgetDone(occurrenceIds: string[]): void {
  const mod = Platform.OS === 'ios' ? native() : null;
  if (occurrenceIds.length > 0 && typeof mod?.clearWidgetDone === 'function') mod.clearWidgetDone(occurrenceIds);
}

const SIRI_KINDS: readonly string[] = ['addReminder', 'newNote', 'openNotes'];

/** Narrows one native Siri request; anything malformed is dropped (a non-string `text` is left out). */
export function toSiriRequest(raw: unknown): SiriRequest | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { id, kind, text, at } = raw as Record<string, unknown>;
  if (typeof id !== 'string' || id.length === 0) return null;
  if (typeof kind !== 'string' || !SIRI_KINDS.includes(kind)) return null;
  if (typeof at !== 'number' || !Number.isFinite(at)) return null;
  return { id, kind: kind as SiriRequest['kind'], ...(typeof text === 'string' ? { text } : {}), at };
}

/**
 * iOS: the Siri / Shortcuts requests that opened the app and are not handled yet, oldest first. Not cleared by
 * reading: call `clearSiriRequests` once each is handled.
 */
export function pendingSiriRequests(): SiriRequest[] {
  const mod = Platform.OS === 'ios' ? native() : null;
  if (typeof mod?.pendingSiriRequests !== 'function') return [];
  return mod
    .pendingSiriRequests()
    .map(toSiriRequest)
    .filter((r): r is SiriRequest => r !== null)
    .sort((a, b) => a.at - b.at);
}

/** iOS: forgets handled Siri requests. */
export function clearSiriRequests(ids: string[]): void {
  const mod = Platform.OS === 'ios' ? native() : null;
  if (ids.length > 0 && typeof mod?.clearSiriRequests === 'function') mod.clearSiriRequests(ids);
}
