import * as Device from 'expo-device';

/**
 * True on a physical phone; false on a simulator or emulator. Test runs there (every one a fresh install that
 * Firebase would count as a new user) must never reach Analytics or Crashlytics.
 */
export const isRealDevice = (): boolean => Device.isDevice === true;
