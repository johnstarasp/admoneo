import { NativeModule, requireOptionalNativeModule } from 'expo';

import type { AlarmAuthorization, AlarmKitModuleEvents, AlarmSyncOptions, NativeAlarm } from './AlarmKit.types';

declare class AlarmKitModule extends NativeModule<AlarmKitModuleEvents> {
  isSupported(): boolean;
  getAuthorization(): AlarmAuthorization;
  requestAuthorization(): Promise<AlarmAuthorization>;
  /** `options` is Android only (iOS's sync takes one argument). */
  sync(alarms: NativeAlarm[], options?: AlarmSyncOptions): Promise<void>;
  stop(occurrenceIds: string[]): Promise<void>;
  scheduledOccurrenceIds(): Promise<string[]>;
  /** Raw native payload; validated into `AlertingAlarm | null` by `src/index.ts`. */
  currentAlerting(): Promise<unknown>;
  /** Raw native payload; validated into `AlarmAction` by `src/index.ts`. */
  drainActions(): Promise<unknown[]>;
  /** Android only: opens the most relevant alarm settings screen; false when none could be opened. */
  openAlarmSettings(): Promise<boolean>;
  /**
   * iOS only: opens the app's notification settings (`UIApplication.openNotificationSettingsURLString`),
   * falling back to its settings page; false when neither opened. Missing in binaries built before it.
   */
  openAppNotificationSettings?(): Promise<boolean>;
  /** iOS only: Done taps on the widget not applied yet (raw; validated by `src/index.ts`). Missing in older binaries. */
  pendingWidgetDone?(): unknown[];
  /** iOS only: forgets these applied Done taps. Missing in older binaries. */
  clearWidgetDone?(occurrenceIds: string[]): void;
  /** iOS only: Siri / Shortcuts requests that opened the app, not handled yet (raw). Missing in older binaries. */
  pendingSiriRequests?(): unknown[];
  /** iOS only: forgets these handled Siri requests. Missing in older binaries. */
  clearSiriRequests?(ids: string[]): void;
}

export type { AlarmKitModule };

let loaded = false;
let cached: AlarmKitModule | null = null;

/**
 * Loads the native module lazily so web (which has no native implementation) never looks it up. Returns null when the binary has no `AlarmKit` module (Expo Go, a dev client
 * built before this module existed) instead of throwing, so the app falls back to notifications.
 */
export function getAlarmKitModule(): AlarmKitModule | null {
  if (!loaded) {
    loaded = true;
    try {
      cached = requireOptionalNativeModule<AlarmKitModule>('AlarmKit');
    } catch {
      cached = null;
    }
  }
  return cached;
}
