import { StatusBar } from 'expo-status-bar';

import { useTheme } from '@/theme';

/** Status bar text follows the app's resolved theme (Settings: System / Light / Dark), not the system's. */
export function ThemedStatusBar() {
  const { scheme } = useTheme();
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}
