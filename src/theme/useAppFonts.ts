import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import { useFonts } from 'expo-font';

import { iconFont } from './icon-font';

/** Resolves true once the app fonts are ready (they are also embedded natively by the expo-font plugin). */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    // Android's Material Symbols font (none on iOS), so icons do not pop in after the splash screen.
    ...(iconFont ? { [iconFont.name]: iconFont.font } : {}),
  });
  // A font failure must not brick the app; fall back to system fonts.
  return loaded || error !== null;
}
