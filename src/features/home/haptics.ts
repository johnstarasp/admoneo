import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Haptics are best-effort feedback: a failure must never affect the action itself.
const ignore = () => undefined;

export const haptics = {
  success(): void {
    const p =
      Platform.OS === 'android'
        ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm)
        : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    p.catch(ignore);
  },
  light(): void {
    const p =
      Platform.OS === 'android'
        ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Context_Click)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    p.catch(ignore);
  },
};
