import type { TFunction } from 'i18next';
import { ActionSheetIOS, Platform } from 'react-native';

import type { Note, NotesSort } from '@/domain/notes';
import { showAlert } from '@/features/shared/native-alert';

import { SORT_OPTIONS } from './constants';

export type NoteActionHandlers = {
  onTogglePin: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
};

/**
 * A note's long-press actions: Pin / Unpin, Archive, Delete, Cancel; an archived note offers only
 * Unarchive, Delete, Cancel (it cannot be pinned). iOS: action sheet. Android: a native alert, which holds
 * at most three buttons, so Cancel there is a tap outside or Back.
 */
export const showNoteActions = (note: Note, heading: string, t: TFunction, handlers: NoteActionHandlers): void => {
  const actions = note.archived
    ? [
        { label: t('notes.unarchive'), run: handlers.onToggleArchive, destructive: false },
        { label: t('actions.delete'), run: handlers.onDelete, destructive: true },
      ]
    : [
        { label: t(note.pinned ? 'notes.unpin' : 'notes.pin'), run: handlers.onTogglePin, destructive: false },
        { label: t('notes.archive'), run: handlers.onToggleArchive, destructive: false },
        { label: t('actions.delete'), run: handlers.onDelete, destructive: true },
      ];
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: heading,
        options: [...actions.map((a) => a.label), t('actions.cancel')],
        destructiveButtonIndex: actions.findIndex((a) => a.destructive),
        cancelButtonIndex: actions.length,
      },
      (index) => actions[index]?.run(),
    );
    return;
  }
  const buttons = actions.map((a) => ({
    text: a.label,
    onPress: a.run,
    style: a.destructive ? ('destructive' as const) : ('default' as const),
  }));
  // Only two actions: room for an explicit Cancel as well.
  showAlert(heading, undefined, note.archived ? [{ text: t('actions.cancel'), style: 'cancel' }, ...buttons] : buttons, {
    cancelable: true,
  });
};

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
