import { StatusBar } from 'expo-status-bar';

import { useTheme } from '@/theme';

import { statusBarStyleFor } from './status-bar-style';

/** Status bar text follows the app's resolved theme (Settings: System / Light / Dark), not the system's. */
export const ThemedStatusBar = () => {
  const { scheme } = useTheme();
  return <StatusBar style={statusBarStyleFor(scheme)} />;
};
