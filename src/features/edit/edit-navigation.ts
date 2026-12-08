import { router } from 'expo-router';
import { Linking, Platform } from 'react-native';

/** Closes the sheet, or goes Home when it was opened directly. */
export const closeEdit = (): void => {
  if (router.canGoBack()) router.back();
  else router.replace('/');
};

export const openSystemSettings = (): void => {
  Linking.openSettings().catch(() => undefined); // best-effort deep link
};

/** Android presents this screen full-screen (not as a sheet), so it clears the status bar itself. */
export const topInset = (top: number) => (Platform.OS === 'android' ? top : 0);
