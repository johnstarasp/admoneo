import { NativeModule, requireNativeModule } from 'expo';

import type { AlarmAction, AlarmAuthorization, AlarmKitModuleEvents, NativeAlarm } from './AlarmKit.types';

declare class AlarmKitModule extends NativeModule<AlarmKitModuleEvents> {
  isSupported(): boolean;
  getAuthorization(): AlarmAuthorization;
  requestAuthorization(): Promise<AlarmAuthorization>;
  sync(alarms: NativeAlarm[]): Promise<void>;
  scheduledOccurrenceIds(): Promise<string[]>;
  drainActions(): Promise<AlarmAction[]>;
}

export type { AlarmKitModule };

let cached: AlarmKitModule | null = null;

/**
 * Loads the native module lazily so non-iOS platforms (which have no native
 * implementation yet) never call `requireNativeModule`.
 */
export function getAlarmKitModule(): AlarmKitModule {
  if (!cached) cached = requireNativeModule<AlarmKitModule>('AlarmKit');
  return cached;
}
