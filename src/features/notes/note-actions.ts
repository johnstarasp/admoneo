import type { TFunction } from 'i18next';
import { ActionSheetIOS, Platform } from 'react-native';

import type { NoteKind, NotesSort } from '@/domain/notes';
import { showAlert } from '@/features/shared/native-alert';

import { SORT_OPTIONS } from './constants';

/** Native confirm before deleting a note. */
export const confirmDeleteNote = (heading: string, t: TFunction, onDelete: () => void): void => {
  showAlert(t('notes.deleteConfirmTitle'), t('notes.deleteConfirmMessage', { title: heading }), [
    { text: t('actions.cancel'), style: 'cancel' },
    { text: t('actions.delete'), style: 'destructive', onPress: onDelete },
  ]);
};

/** The sort choices: My order / Newest first / Oldest first (the current one is greyed out on iOS). */
export const showSortSheet = (current: NotesSort, t: TFunction, onChoose: (sort: NotesSort) => void): void => {
  const labels = SORT_OPTIONS.map((o) => t(o.labelKey));
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: t('notes.sort'),
        options: [...labels, t('actions.cancel')],
        cancelButtonIndex: labels.length,
        disabledButtonIndices: [SORT_OPTIONS.findIndex((o) => o.value === current)],
      },
      (index) => {
        const choice = SORT_OPTIONS[index];
        if (choice) onChoose(choice.value);
      },
    );
    return;
  }
  showAlert(
    t('notes.sort'),
    undefined,
    SORT_OPTIONS.map((o, i) => ({ text: labels[i], onPress: () => onChoose(o.value) })),
    { cancelable: true },
  );
};

/**
 * The editor's More (⋯) menu: Convert to checklist / Convert to text. iOS: action sheet. Android: a native
 * alert (Cancel is a tap outside or Back).
 */
export const showNoteMoreActions = (kind: NoteKind, t: TFunction, onConvert: () => void): void => {
  const label = t(kind === 'checklist' ? 'notes.convertToText' : 'notes.convertToChecklist');
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { options: [label, t('actions.cancel')], cancelButtonIndex: 1 },
      (index) => {
        if (index === 0) onConvert();
      },
    );
    return;
  }
  showAlert(t('notes.moreActions'), undefined, [{ text: label, onPress: onConvert }], { cancelable: true });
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
