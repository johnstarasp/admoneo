import type { TFunction } from 'i18next';
import { ActionSheetIOS, Platform } from 'react-native';

import type { Note, NoteKind, NotesSort } from '@/domain/notes';
import { showAlert } from '@/features/shared/native-alert';

import { SORT_OPTIONS } from './constants';

export type NoteActionHandlers = {
  onTogglePin: () => void;
  onMakeReminder: () => void;
  onToggleArchive: () => void;
  onDelete: () => void;
};

/**
 * A note's long-press actions: Pin / Unpin, Make reminder, Archive, Delete, Cancel; an archived note offers only
 * Unarchive, Delete, Cancel (it can be neither pinned nor given a reminder). iOS: action sheet. Android: a native alert, which holds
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
        { label: t('notes.makeReminder'), run: handlers.onMakeReminder, destructive: false },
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
  showAndroidActions(heading, actions, t, note.archived);
};

type Action = { label: string; run: () => void; destructive: boolean };

/** An Android alert holds three buttons: more actions than that go behind a "More actions" button. */
const showAndroidActions = (heading: string, actions: Action[], t: TFunction, withCancel: boolean): void => {
  const toButton = (a: Action) => ({
    text: a.label,
    onPress: a.run,
    style: a.destructive ? ('destructive' as const) : ('default' as const),
  });
  if (actions.length > 3) {
    const more = { text: t('notes.moreActions'), onPress: () => showAndroidActions(heading, actions.slice(2), t, true) };
    showAlert(heading, undefined, [...actions.slice(0, 2).map(toButton), more], { cancelable: true });
    return;
  }
  // Only two actions: room for an explicit Cancel as well.
  const buttons = actions.map(toButton);
  showAlert(heading, undefined, withCancel ? [{ text: t('actions.cancel'), style: 'cancel' }, ...buttons] : buttons, {
    cancelable: true,
  });
};

/** What kind of note to create: Text or Checklist (iOS action sheet; Android alert, Cancel is a tap outside). */
export const showNewNoteChooser = (t: TFunction, onChoose: (kind: 'text' | 'checklist') => void): void => {
  const kinds = [
    { label: t('notes.typeText'), kind: 'text' as const },
    { label: t('notes.typeChecklist'), kind: 'checklist' as const },
  ];
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { title: t('notes.newNote'), options: [...kinds.map((k) => k.label), t('actions.cancel')], cancelButtonIndex: kinds.length },
      (index) => {
        const choice = kinds[index];
        if (choice) onChoose(choice.kind);
      },
    );
    return;
  }
  showAlert(
    t('notes.newNote'),
    undefined,
    kinds.map((k) => ({ text: k.label, onPress: () => onChoose(k.kind) })),
    { cancelable: true },
  );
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

/** Native confirm before a checklist with ticked items becomes text (the ticks are lost). */
export const confirmConvertToText = (t: TFunction, onConvert: () => void): void => {
  showAlert(t('notes.convertToTextTitle'), t('notes.convertToTextMessage'), [
    { text: t('actions.cancel'), style: 'cancel' },
    { text: t('notes.convert'), onPress: onConvert },
  ]);
};
