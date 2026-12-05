import type { TFunction } from 'i18next';
import { ActionSheetIOS, Platform } from 'react-native';

import { showAlert } from './native-alert';

/** Native confirm before deleting a one-time reminder. */
export function confirmDelete(title: string, t: TFunction, onDelete: () => void): void {
  showAlert(t('home.deleteConfirmTitle'), t('home.deleteConfirmMessage', { title }), [
    { text: t('actions.cancel'), style: 'cancel' },
    { text: t('actions.delete'), style: 'destructive', onPress: onDelete },
  ]);
}

/** Repeating reminder: "Skip this one" / "Delete reminder" / Cancel. */
export function askSkipOrDelete(
  title: string,
  t: TFunction,
  handlers: { onSkip: () => void; onDelete: () => void },
): void {
  const heading = t('home.repeatDeleteTitle', { title });
  const message = t('home.repeatDeleteMessage');
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: heading,
        message,
        options: [t('actions.skipThisOne'), t('actions.deleteReminder'), t('actions.cancel')],
        destructiveButtonIndex: 1,
        cancelButtonIndex: 2,
      },
      (index) => {
        if (index === 0) handlers.onSkip();
        else if (index === 1) handlers.onDelete();
      },
    );
    return;
  }
  showAlert(heading, message, [
    { text: t('actions.cancel'), style: 'cancel' },
    { text: t('actions.deleteReminder'), style: 'destructive', onPress: handlers.onDelete },
    { text: t('actions.skipThisOne'), onPress: handlers.onSkip },
  ]);
}

/**
 * Native confirm before stopping a repeat. `nextWhen` names the next occurrence, which stays
 * (null: there is none, the series just stops).
 */
export function confirmStopRepeating(t: TFunction, nextWhen: string | null, onStop: () => void): void {
  const message =
    nextWhen !== null ? t('detail.stopConfirmMessage', { when: nextWhen }) : t('detail.stopConfirmMessageNoNext');
  showAlert(t('detail.stopConfirmTitle'), message, [
    { text: t('actions.cancel'), style: 'cancel' },
    { text: t('actions.stopRepeating'), style: 'destructive', onPress: onStop },
  ]);
}
