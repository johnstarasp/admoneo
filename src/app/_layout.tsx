import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { CONTENT_RISE, LaunchAnimation } from '@/components/LaunchAnimation';
import { getLaunchVariant } from '@/components/launch/variant';
import { getSettings, useSettings, type DiagnosticsConsent } from '@/data/settings';
import { initI18n, setLanguage, useT } from '@/i18n';
import { AppServicesProvider } from '@/services/app-services';
import { applyConsentAndTrack } from '@/services/diagnostics';
import { useScreenTracking } from '@/services/screen-tracking';
import { ThemeProvider, useTheme } from '@/theme';
import { useAppFonts } from '@/theme/useAppFonts';

void SplashScreen.preventAutoHideAsync();
// Must run before the notification scheduler is created so action titles are localized.
initI18n(getSettings().language);
/** The launch animation plays once per cold start (module state survives a RootLayout remount). */
let launchPlayed = false;
const launchVariant = getLaunchVariant();

/** Home sits under the launch overlay; variant C lets it rise into place as the overlay fades. */
function LaunchContent({ shift, children }: { shift: SharedValue<number>; children: ReactNode }) {
  const { colors } = useTheme();
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: shift.value }] }));
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <Animated.View style={[styles.fill, style]}>{children}</Animated.View>
    </View>
  );
}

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
  const contentShift = useSharedValue(!launchPlayed && launchVariant === 'C' ? CONTENT_RISE : 0);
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
            <LaunchContent shift={contentShift}>
              <AppStack />
            </LaunchContent>
          </AppServicesProvider>
          {/* Covers the already-mounted app until the brand animation ends; never gates loading. */}
          {!launchDone && (
            <LaunchAnimation
              play={splashHidden}
              onFinish={finishLaunch}
              variant={launchVariant}
              contentShift={contentShift}
            />
          )}
        </ThemeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

// The ErrorBoundary inside AppServicesProvider is the "Try again" screen and reports via telemetry.
export default RootLayout;

const styles = StyleSheet.create({ fill: { flex: 1 } });
