import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, useColorScheme } from 'react-native';
import { getColors, type ColorRole, type Scheme } from './colors';
import { motion } from './motion';
import type { PaletteName } from './palette';
import { radii } from './radii';
import { shadows } from './shadows';
import { space } from './spacing';
import { typography } from './typography';

export type ThemePreference = 'system' | 'light' | 'dark';

export type Theme = {
  scheme: Scheme;
  palette: PaletteName;
  colors: Record<ColorRole, string>;
  typography: typeof typography;
  space: typeof space;
  radii: typeof radii;
  shadows: typeof shadows;
  motion: typeof motion;
};

const ThemeContext = createContext<Theme | null>(null);

function useHighContrast(): boolean {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    const isIOS = Platform.OS === 'ios';
    const query = isIOS
      ? AccessibilityInfo.isDarkerSystemColorsEnabled
      : AccessibilityInfo.isHighTextContrastEnabled;
    const event = isIOS ? 'darkerSystemColorsChanged' : 'highTextContrastChanged';

    // Accessibility query is an I/O boundary; absence/failure means "off".
    query?.call(AccessibilityInfo)
      ?.then((v) => {
        if (active) setEnabled(v);
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener(event, (v: boolean) => setEnabled(v));
    return () => {
      active = false;
      sub?.remove();
    };
  }, []);

  return enabled;
}

export function ThemeProvider({
  preference = 'system',
  palette = 'periwinkle',
  children,
}: {
  preference?: ThemePreference;
  palette?: PaletteName;
  children: ReactNode;
}) {
  const system = useColorScheme();
  const highContrast = useHighContrast();
  const scheme: Scheme = preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
  const platform = Platform.OS === 'android' ? 'android' : 'ios';

  const value = useMemo<Theme>(
    () => ({
      scheme,
      palette,
      colors: getColors(scheme, { platform, highContrast, palette }),
      typography,
      space,
      radii,
      shadows,
      motion,
    }),
    [scheme, platform, highContrast, palette],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme must be used within a ThemeProvider');
  return theme;
}
