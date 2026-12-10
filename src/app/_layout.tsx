import { usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { LaunchAnimationContainer } from '@/components/LaunchAnimationContainer';
import { ThemedStatusBar } from '@/components/ThemedStatusBar';
import { getSettings, useSettings, type DiagnosticsConsent } from '@/data/settings';
import { PromptHost } from '@/features/shared/PromptHost';
import { initI18n, setLanguage } from '@/i18n';
import { AppStack } from '@/navigation/AppStack';
import { ROOT_ROUTE_SETTINGS } from '@/navigation/constants';
import { styles } from '@/navigation/root-layout.styles';
import { AppServicesProvider } from '@/services/app-services';
import { applyConsentAndTrack } from '@/services/diagnostics';
import { useScreenTracking } from '@/services/screen-tracking';
import { ThemeProvider } from '@/theme';
import { useAppFonts } from '@/theme/useAppFonts';
import { useNativeColorScheme } from '@/theme/useNativeColorScheme';

void SplashScreen.preventAutoHideAsync();
// The launch animation's first frame is identical to the splash, so drop it instantly: Android otherwise
// fades it out over 400 ms on top of the animation (a ghost of the bell while it rings).
SplashScreen.setOptions({ duration: 0, fade: false });
// Must run before the notification scheduler is created so action titles are localized.
initI18n(getSettings().language);
/** The launch animation plays once per cold start (module state survives a RootLayout remount). */
let launchPlayed = false;

const RootLayout = () => {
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
          {/* Every in-app confirm, notice and choice (showAlert), drawn in the app's look over everything. */}
          <PromptHost />
          {/* Covers the already-mounted app until the brand animation ends; never gates loading. */}
          {!launchDone && (
            // A cold start from a notification or alarm opens on the reminder, not Home: no glide then.
            <LaunchAnimationContainer play={splashHidden} onFinish={finishLaunch} onHome={pathname === '/'} />
          )}
        </ThemeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
};

// The ErrorBoundary inside AppServicesProvider is the "Try again" screen and reports via telemetry.
export default RootLayout;

// The name expo-router reads route settings from.
export const unstable_settings = ROOT_ROUTE_SETTINGS;
