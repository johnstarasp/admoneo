import { Stack, usePathname, useRootNavigationState } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { LaunchAnimation } from '@/components/LaunchAnimation';
import { statusBarStyleFor, ThemedStatusBar } from '@/components/ThemedStatusBar';
import { getSettings, useSettings, type DiagnosticsConsent } from '@/data/settings';
import { initI18n, setLanguage, useT } from '@/i18n';
import { sheetDetentsFor } from '@/navigation/sheet-detents';
import { backTitle, screenTitle } from '@/navigation/stack-titles';
import { AppServicesProvider } from '@/services/app-services';
import { applyConsentAndTrack } from '@/services/diagnostics';
import { useScreenTracking } from '@/services/screen-tracking';
import { ThemeProvider, useTheme } from '@/theme';
import { useAppFonts } from '@/theme/useAppFonts';
import { useNativeColorScheme } from '@/theme/useNativeColorScheme';
import { scaledSize, TEXT_SCALE_CAPS, useTextScale } from '@/theme/useTextScale';

void SplashScreen.preventAutoHideAsync();
// The launch animation's first frame is identical to the splash, so drop it instantly: Android otherwise
// fades it out over 400 ms on top of the animation (a ghost of the bell while it rings).
SplashScreen.setOptions({ duration: 0, fade: false });
// Must run before the notification scheduler is created so action titles are localized.
initI18n(getSettings().language);
/** iOS draws stack header titles at a fixed 17 pt (bold system font) whatever the text size. */
const IOS_HEADER_TITLE_SIZE = 17;
/** Android's toolbar title is 20 dp and does not follow the font scale either. */
const ANDROID_HEADER_TITLE_SIZE = 20;

/** The launch animation plays once per cold start (module state survives a RootLayout remount). */
let launchPlayed = false;

function AppStack() {
  const t = useT();
  const { colors, scheme } = useTheme();
  // Read during render (navigation.getState() would be stale there) so a push re-renders with the new stack.
  const navState = useRootNavigationState();
  const { fontScale, isLarge } = useTextScale();
  // Android and large text: the sheet opens at full height (see sheetDetentsFor).
  const sheetDetents = sheetDetentsFor(Platform.OS, isLarge);
  // Native header titles stay at their default size whatever the text size; grow them like a title (capped).
  // Untouched at the default size. iOS takes points; Android applies the size in sp (it multiplies by the
  // font scale itself), so it gets the target divided by the scale.
  const headerTitleStyle =
    Platform.OS === 'ios'
      ? { fontSize: scaledSize(IOS_HEADER_TITLE_SIZE, fontScale, TEXT_SCALE_CAPS.title) }
      : Platform.OS === 'android' && fontScale > 1
        ? { fontSize: Math.round(scaledSize(ANDROID_HEADER_TITLE_SIZE, fontScale, TEXT_SCALE_CAPS.title) / fontScale) }
        : undefined;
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
      <Stack.Screen
        name="reminder/new"
        options={{
          presentation: 'formSheet',
          sheetAllowedDetents: sheetDetents,
          sheetGrabberVisible: true,
          headerShown: false, // the sheet draws its own Cancel / title row
        }}
      />
      <Stack.Screen name="reminder/[id]/index" />
      <Stack.Screen
        name="reminder/[id]/edit"
        options={{
          presentation: 'formSheet',
          sheetAllowedDetents: sheetDetents,
          sheetGrabberVisible: true,
          headerShown: false, // the sheet draws its own Cancel / title row
        }}
      />
    </Stack>
  );
}

function RootLayout() {
  const settings = useSettings();
  const fontsReady = useAppFonts();
  const currentScreen = useScreenTracking(); // screen_view once per focus; sent only with consent
  const pathname = usePathname();

  useEffect(() => {
    setLanguage(settings.language);
  }, [settings.language]);

  // Startup and every later change: Crashlytics + Analytics collect only while consent is 'granted'.
  // The previous value lets it drop reports cached without consent; this is the only caller. On a grant
  // it then logs the grant and the current screen, after collection is on.
  const appliedConsent = useRef<DiagnosticsConsent | null>(null);
  useEffect(() => {
    const previous = appliedConsent.current;
    appliedConsent.current = settings.diagnosticsConsent;
    void applyConsentAndTrack(settings.diagnosticsConsent, previous, currentScreen);
  }, [settings.diagnosticsConsent, currentScreen]);

  const [splashHidden, setSplashHidden] = useState(false);
  const [launchDone, setLaunchDone] = useState(launchPlayed);
  const hideSplash = useCallback(() => {
    SplashScreen.hideAsync().catch(() => undefined);
    setSplashHidden(true);
  }, []);
  const finishLaunch = useCallback(() => {
    launchPlayed = true;
    setLaunchDone(true);
  }, []);
  // Native dialogs and pickers follow the in-app theme. Only after the launch animation, which matches the
  // native splash (drawn in the system appearance).
  useNativeColorScheme(launchDone ? settings.theme : 'system');

  if (!fontsReady) return null;

  return (
    <GestureHandlerRootView style={styles.fill}>
      {/* Tracks the keyboard for KeyboardAwareScrollView / KeyboardStickyView (Add / Edit sheet). */}
      <KeyboardProvider>
        <ThemeProvider preference={settings.theme}>
          <ThemedStatusBar />
          <AppServicesProvider onReady={hideSplash}>
            <AppStack />
          </AppServicesProvider>
          {/* Covers the already-mounted app until the brand animation ends; never gates loading. */}
          {!launchDone && (
            // A cold start from a notification or alarm opens on the reminder, not Home: no glide then.
            <LaunchAnimation play={splashHidden} onFinish={finishLaunch} onHome={pathname === '/'} />
          )}
        </ThemeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

// The ErrorBoundary inside AppServicesProvider is the "Try again" screen and reports via telemetry.
export default RootLayout;

const styles = StyleSheet.create({ fill: { flex: 1 } });
