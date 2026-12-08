import { Stack, useRootNavigationState } from 'expo-router';
import { Platform } from 'react-native';

import { statusBarStyleFor } from '@/components/status-bar-style';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { headerTitleStyleFor } from './header-title-style';
import { sheetOptionsFor } from './sheet-detents';
import { backTitle, screenTitle } from './stack-titles';

/** The app's native stack: per-screen titles, back titles, colours and sheet presentation. */
export const AppStack = () => {
  const t = useT();
  const { colors, scheme } = useTheme();
  // Read during render (navigation.getState() would be stale there) so a push re-renders with the new stack.
  const navState = useRootNavigationState();
  const { fontScale, isLarge } = useTextScale();
  const sheetOptions = sheetOptionsFor(Platform.OS, isLarge);
  const headerTitleStyle = headerTitleStyleFor(Platform.OS, fontScale);
  return (
    <Stack
      // A function so it re-runs on every render: titles and back titles follow a language change at once.
      // The back title is explicit because iOS otherwise shows the stale title stored on the hidden screen below.
      screenOptions={({ route }) => ({
        title: screenTitle(route.name, t),
        headerBackTitle: backTitle(navState, route.key, t),
        headerShadowVisible: false,
        // The native stack owns the status bar per screen (default 'auto' = the system's appearance); pin it to the app's scheme.
        statusBarStyle: statusBarStyleFor(scheme),
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerTitleStyle,
        contentStyle: { backgroundColor: colors.background },
      })}
    >
      {/* Home draws its own large title, subtitle and header buttons; its title backs the back button. */}
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="history" />
      <Stack.Screen name="settings" />
      <Stack.Screen name="reminder/new" options={sheetOptions} />
      <Stack.Screen name="reminder/[id]/index" />
      <Stack.Screen name="reminder/[id]/edit" options={sheetOptions} />
    </Stack>
  );
};
