import { useRootNavigationState, type NativeStackNavigationOptions } from 'expo-router';
import { Platform } from 'react-native';

import { statusBarStyleFor } from '@/components/status-bar-style';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { useTextScale } from '@/theme/useTextScale';

import { headerTitleStyleFor } from './header-title-style';
import { backTitle, screenTitle } from './stack-titles';

type ScreenOptionsArgs = { route: { name: string; key?: string } };

/** Per-screen options shared by every native stack: titles, back titles, colours and the status bar. */
export const useStackScreenOptions = (): ((args: ScreenOptionsArgs) => NativeStackNavigationOptions) => {
  const t = useT();
  const { colors, scheme } = useTheme();
  // Read during render (navigation.getState() would be stale there) so a push re-renders with the new stack.
  const navState = useRootNavigationState();
  const { fontScale } = useTextScale();
  const headerTitleStyle = headerTitleStyleFor(Platform.OS, fontScale);
  // A function so it re-runs on every render: titles and back titles follow a language change at once.
  // The back title is explicit because iOS otherwise shows the stale title stored on the hidden screen below.
  return ({ route }) => ({
    title: screenTitle(route.name, t),
    headerBackTitle: backTitle(navState, route.key, t),
    headerShadowVisible: false,
    // The native stack owns the status bar per screen (default 'auto' = the system's appearance); pin it to the app's scheme.
    statusBarStyle: statusBarStyleFor(scheme),
    // iOS: pin the native bar (and the search field inside it) to the app's scheme. Left unset, expo-router takes it from
    // its default navigation theme (always light) and UIKit keeps an already-mounted bar in the old appearance after an
    // in-app theme switch, so the search placeholder and magnifier stayed dark on the dark field.
    headerUserInterfaceStyle: scheme,
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.text,
    headerTitleStyle,
    contentStyle: { backgroundColor: colors.background },
  });
};
