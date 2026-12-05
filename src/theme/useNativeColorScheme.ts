import { useEffect } from 'react';
import { Appearance } from 'react-native';

import type { ThemePreference } from './ThemeProvider';

/**
 * Native UI the app does not draw (alert dialogs, date and time pickers, the iOS keyboard) follows the
 * system appearance; with the in-app theme set to Light or Dark it would stay in the system's. This
 * overrides the native appearance with the in-app choice ('unspecified' hands it back to the system).
 */
export function useNativeColorScheme(preference: ThemePreference): void {
  useEffect(() => {
    Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
  }, [preference]);
}
