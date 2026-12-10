import type { SFSymbol } from 'expo-symbols';
import type { TFunction } from 'i18next';
import type { ImageSourcePropType } from 'react-native';

import type { Note } from '@/domain/notes';

import { NOTE_MENU_ICONS } from './constants';

/** What can be done to a note from its row: swipe, context menu, or accessibility action. Stable identities. */
export type NoteActionHandlers = {
  onTogglePin: (note: Note) => void;
  onMakeReminder: (note: Note) => void;
  onToggleArchive: (note: Note) => void;
  onDelete: (note: Note) => void;
};

export type NoteMenuActionKey = 'pin' | 'unpin' | 'makeReminder' | 'archive' | 'unarchive' | 'delete';
/** SF Symbol in the iOS menu; a vector drawable in the Android (Compose) menu. */
export type NoteMenuIcon = { ios: SFSymbol; android: ImageSourcePropType };
export type NoteMenuAction = {
  key: NoteMenuActionKey;
  label: string;
  icon: NoteMenuIcon;
  destructive: boolean;
  onPress: () => void;
};

const LABEL_KEYS: Record<NoteMenuActionKey, string> = {
  pin: 'notes.pin',
  unpin: 'notes.unpin',
  makeReminder: 'notes.makeReminder',
  archive: 'notes.archive',
  unarchive: 'notes.unarchive',
  delete: 'actions.delete',
};

/**
 * A note's actions, in menu order: Pin / Unpin, Make reminder, Archive, Delete. An archived note can be
 * neither pinned nor given a reminder: Unarchive, Delete.
 */
export const noteMenuActions = (note: Note, t: TFunction, handlers: NoteActionHandlers): NoteMenuAction[] => {
  const run: Record<NoteMenuActionKey, () => void> = {
    pin: () => handlers.onTogglePin(note),
    unpin: () => handlers.onTogglePin(note),
    makeReminder: () => handlers.onMakeReminder(note),
    archive: () => handlers.onToggleArchive(note),
    unarchive: () => handlers.onToggleArchive(note),
    delete: () => handlers.onDelete(note),
  };
  const keys: NoteMenuActionKey[] = note.archived
    ? ['unarchive', 'delete']
    : [note.pinned ? 'unpin' : 'pin', 'makeReminder', 'archive', 'delete'];
  return keys.map((key) => ({
    key,
    label: t(LABEL_KEYS[key]),
    icon: NOTE_MENU_ICONS[key],
    destructive: key === 'delete',
    onPress: run[key],
  }));
};
