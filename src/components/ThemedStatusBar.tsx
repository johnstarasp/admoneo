import { StatusBar } from 'expo-status-bar';

import { useTheme } from '@/theme';
import type { Scheme } from '@/theme/colors';

/** Status bar content is dark on the light scheme and light on the dark one. */
export function statusBarStyleFor(scheme: Scheme): 'light' | 'dark' {
  return scheme === 'dark' ? 'light' : 'dark';
}

/** Status bar text follows the app's resolved theme (Settings: System / Light / Dark), not the system's. */
export function ThemedStatusBar() {
  const { scheme } = useTheme();
  return <StatusBar style={statusBarStyleFor(scheme)} />;
}
