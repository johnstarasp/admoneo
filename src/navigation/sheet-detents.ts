import type { NativeStackNavigationOptions } from 'expo-router';

/** Add / Edit sheet heights as fractions of the screen. */
const SHEET_DETENTS = [0.75, 1];
const SHEET_DETENTS_FULL = [1];

/**
 * How Add / Edit are presented. iOS: a form sheet that opens at 3/4 with a pull to full height (large text:
 * full height, since 3/4 leaves too little room). The discard guard blocks its drag-down natively.
 * Android: a full-screen modal. An Android form sheet can always be dragged or overscrolled closed
 * (react-native-screens ignores preventNativeDismiss there), which would slip past the discard prompt
 * and leave the JS stack out of step with the native one. A modal has no drag-to-dismiss; hardware back
 * and Cancel still go through the guard.
 */
export function sheetOptionsFor(os: string, isLarge: boolean): NativeStackNavigationOptions {
  if (os === 'android') return { presentation: 'modal', headerShown: false };
  return {
    presentation: 'formSheet',
    sheetAllowedDetents: isLarge ? SHEET_DETENTS_FULL : SHEET_DETENTS,
    sheetGrabberVisible: true,
    headerShown: false, // the sheet draws its own Cancel / title row
  };
}
