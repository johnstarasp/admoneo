import type { TFunction } from 'i18next';

import { showAlert } from './prompts';

/** Confirm before deleting a one-time reminder. */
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
  // Three choices: the app's action sheet (see promptKind).
  showAlert(t('home.repeatDeleteTitle', { title }), t('home.repeatDeleteMessage'), [
    { text: t('actions.skipThisOne'), id: 'skip', onPress: handlers.onSkip },
    { text: t('actions.deleteReminder'), id: 'delete', style: 'destructive', onPress: handlers.onDelete },
    { text: t('actions.cancel'), style: 'cancel' },
  ]);
}

/**
 * Confirm before stopping a repeat. `nextWhen` names the next occurrence, which stays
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
