import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { LaunchAnimation } from '@/components/LaunchAnimation';
import { getSettings, useSettings, type DiagnosticsConsent } from '@/data/settings';
import { initI18n, setLanguage, useT } from '@/i18n';
import { AppServicesProvider } from '@/services/app-services';
import { applyConsentAndTrack } from '@/services/diagnostics';
import { useScreenTracking } from '@/services/screen-tracking';
import { ThemeProvider, useTheme } from '@/theme';
import { useAppFonts } from '@/theme/useAppFonts';

void SplashScreen.preventAutoHideAsync();
// The launch animation's first frame is identical to the splash, so drop it instantly: Android otherwise
// fades it out over 400 ms on top of the animation (a ghost of the bell while it rings).
SplashScreen.setOptions({ duration: 0, fade: false });
// Must run before the notification scheduler is created so action titles are localized.
initI18n(getSettings().language);
/** The launch animation plays once per cold start (module state survives a RootLayout remount). */
let launchPlayed = false;

function AppStack() {
  const t = useT();
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      {/* Home draws its own large title, subtitle and header buttons; the title backs the back button. */}
      <Stack.Screen name="index" options={{ title: t('home.title'), headerShown: false }} />
      <Stack.Screen name="history" options={{ title: t('screens.history') }} />
      <Stack.Screen name="settings" options={{ title: t('screens.settings') }} />
      <Stack.Screen
        name="reminder/new"
        options={{
          title: t('screens.newReminder'),
          presentation: 'formSheet',
          sheetAllowedDetents: [0.75, 1],
          sheetGrabberVisible: true,
          headerShown: false, // the sheet draws its own Cancel / title row
        }}
      />
      <Stack.Screen name="reminder/[id]/index" options={{ title: t('screens.reminder') }} />
      <Stack.Screen
        name="reminder/[id]/edit"
        options={{
          title: t('screens.editReminder'),
          presentation: 'formSheet',
          sheetAllowedDetents: [0.75, 1],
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

  if (!fontsReady) return null;

  return (
    <GestureHandlerRootView style={styles.fill}>
      {/* Tracks the keyboard for KeyboardAwareScrollView / KeyboardStickyView (Add / Edit sheet). */}
      <KeyboardProvider>
        <ThemeProvider preference={settings.theme} palette={settings.palette}>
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
