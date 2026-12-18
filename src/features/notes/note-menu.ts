import type { TFunction } from 'i18next';

import type { IconName } from '@/components/icons';
import type { Note } from '@/domain/notes';

import { NOTE_MENU_ICONS } from './constants';

/** What can be done to a note from its row: swipe, the actions sheet, or accessibility action. Stable identities. */
export type NoteActionHandlers = {
  onTogglePin: (note: Note) => void;
  onMakeReminder: (note: Note) => void;
  onToggleArchive: (note: Note) => void;
  onDelete: (note: Note) => void;
  /** Starts multi-select with this note selected. */
  onSelect: (note: Note) => void;
};

export type NoteMenuActionKey = 'select' | 'pin' | 'unpin' | 'makeReminder' | 'archive' | 'unarchive' | 'delete';
export type NoteMenuAction = {
  key: NoteMenuActionKey;
  label: string;
  icon: IconName;
  destructive: boolean;
  onPress: () => void;
};

const LABEL_KEYS: Record<NoteMenuActionKey, string> = {
  select: 'selection.select',
  pin: 'notes.pin',
  unpin: 'notes.unpin',
  makeReminder: 'notes.makeReminder',
  archive: 'notes.archive',
  unarchive: 'notes.unarchive',
  delete: 'actions.delete',
};

/**
 * A note's actions, in the actions sheet's order: Select, Pin / Unpin, Make reminder, Archive, Delete. An archived note can be
 * neither pinned nor given a reminder: Unarchive, Delete.
 */
export const noteMenuActions = (note: Note, t: TFunction, handlers: NoteActionHandlers): NoteMenuAction[] => {
  const run: Record<NoteMenuActionKey, () => void> = {
    select: () => handlers.onSelect(note),
    pin: () => handlers.onTogglePin(note),
    unpin: () => handlers.onTogglePin(note),
    makeReminder: () => handlers.onMakeReminder(note),
    archive: () => handlers.onToggleArchive(note),
    unarchive: () => handlers.onToggleArchive(note),
    delete: () => handlers.onDelete(note),
  };
  const keys: NoteMenuActionKey[] = note.archived
    ? ['select', 'unarchive', 'delete']
    : ['select', note.pinned ? 'unpin' : 'pin', 'makeReminder', 'archive', 'delete'];
  return keys.map((key) => ({
    key,
    label: t(LABEL_KEYS[key]),
    icon: NOTE_MENU_ICONS[key],
    destructive: key === 'delete',
    onPress: run[key],
  }));
};
