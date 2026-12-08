import { Stack } from 'expo-router';
import { Platform } from 'react-native';

import { useTextScale } from '@/theme/useTextScale';

import { sheetOptionsFor } from './sheet-detents';
import { useStackScreenOptions } from './use-stack-screen-options';

/** The app's native stack: per-screen titles, back titles, colours and sheet presentation. */
export const AppStack = () => {
  const screenOptions = useStackScreenOptions();
  const { isLarge } = useTextScale();
  const sheetOptions = sheetOptionsFor(Platform.OS, isLarge);
  return (
    <Stack screenOptions={screenOptions}>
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
