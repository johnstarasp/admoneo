import type { TFunction } from 'i18next';

import { showAlert } from '@/features/shared/native-alert';

/** Native confirm before deleting a note. */
export const confirmDeleteNote = (heading: string, t: TFunction, onDelete: () => void): void => {
  showAlert(t('notes.deleteConfirmTitle'), t('notes.deleteConfirmMessage', { title: heading }), [
    { text: t('actions.cancel'), style: 'cancel' },
    { text: t('actions.delete'), style: 'destructive', onPress: onDelete },
  ]);
};

/** Native notice that the note's text needs more items than a checklist holds, so it stays text. */
export const showTooLongForChecklist = (t: TFunction): void => {
  showAlert(t('notes.tooLongForChecklistTitle'), t('notes.tooLongForChecklistMessage'), [{ text: t('notes.gotIt') }]);
};

/** Native confirm before leaving a new note that was not saved: Keep editing / Discard. */
export const confirmDiscardNewNote = (t: TFunction, onDiscard: () => void): void => {
  showAlert(t('notes.discardNewTitle'), undefined, [
    { text: t('notes.keepEditing'), style: 'cancel' },
    { text: t('notes.discard'), style: 'destructive', onPress: onDiscard },
  ]);
};

/** Native confirm before a checklist with ticked items becomes text (the ticks are lost). */
export const confirmConvertToText = (t: TFunction, onConvert: () => void): void => {
  showAlert(t('notes.convertToTextTitle'), t('notes.convertToTextMessage'), [
    { text: t('actions.cancel'), style: 'cancel' },
    { text: t('notes.convert'), onPress: onConvert },
  ]);
};
