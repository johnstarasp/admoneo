import i18next from 'i18next';
import { Alert, Platform, type AlertButton } from 'react-native';

import { uppercase } from '@/components/text-case';

/**
 * `Alert.alert` for the app's prompts. Android shows dialog buttons in capitals using the system
 * locale's rules, which keep the Greek tonos ("ΑΠΌΡΡΙΨΗ"); in Greek the labels are handed over already
 * in capitals without it, so the platform's caps change nothing.
 */
export function showAlert(title: string, message: string | undefined, buttons: AlertButton[]): void {
  const greekCaps = Platform.OS === 'android' && i18next.language === 'el';
  Alert.alert(
    title,
    message,
    greekCaps ? buttons.map((b) => (b.text ? { ...b, text: uppercase(b.text, 'el') } : b)) : buttons,
  );
}
