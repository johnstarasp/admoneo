import { NativeModule, requireOptionalNativeModule } from 'expo';

import type { AlarmAuthorization, AlarmKitModuleEvents, NativeAlarm } from './AlarmKit.types';

declare class AlarmKitModule extends NativeModule<AlarmKitModuleEvents> {
  isSupported(): boolean;
  getAuthorization(): AlarmAuthorization;
  requestAuthorization(): Promise<AlarmAuthorization>;
  sync(alarms: NativeAlarm[]): Promise<void>;
  stop(occurrenceIds: string[]): Promise<void>;
  scheduledOccurrenceIds(): Promise<string[]>;
  /** Raw native payload; validated into `AlertingAlarm | null` by `src/index.ts`. */
  currentAlerting(): Promise<unknown>;
  /** Raw native payload; validated into `AlarmAction` by `src/index.ts`. */
  drainActions(): Promise<unknown[]>;
}

export type { AlarmKitModule };

let loaded = false;
let cached: AlarmKitModule | null = null;

/**
 * Loads the native module lazily so non-iOS platforms (which have no native implementation yet)
 * never look it up. Returns null when the binary has no `AlarmKit` module (Expo Go, a dev client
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
