import { searchTextOf, type Note, type NoteCategory } from '@/domain/notes';
import type { Occurrence, Reminder } from '@/domain/types';

export function makeReminder(partial: Partial<Reminder> = {}): Reminder {
  return {
    id: 'r1',
    title: 'Take medication',
    note: null,
    alertMode: 'alarm',
    schedule: { type: 'once', dueAt: 1_000_000 },
    snoozeMinutes: 10,
    status: 'active',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
    noteId: null,
    ...partial,
  };
}

export function makeOccurrence(partial: Partial<Occurrence> = {}): Occurrence {
  return {
    id: 'o1',
    reminderId: 'r1',
    scheduledAt: 1_000_000,
    fireAt: 1_000_000,
    status: 'pending',
    snoozeCount: 0,
    completedAt: null,
    updatedAt: 1,
    deletedAt: null,
    plannedTz: 'Europe/Athens',
    ...partial,
  };
}

export function makeNote(partial: Partial<Note> = {}): Note {
  const note: Note = {
    id: 'n1',
    kind: 'text',
    title: 'Note',
    body: '',
    items: [],
    categoryId: null,
    pinned: false,
    archived: false,
    position: 1,
    pinnedPosition: null,
    createdAt: 1,
    updatedAt: 1,
    positionUpdatedAt: 1,
    pinUpdatedAt: 1,
    deletedAt: null,
    searchText: '',
    ...partial,
  };
  return { ...note, searchText: partial.searchText ?? searchTextOf(note) };
}

export function makeCategory(partial: Partial<NoteCategory> = {}): NoteCategory {
  return {
    id: 'c1',
    name: 'Category',
    defaultKey: null,
    color: 'blue',
    icon: 'note',
    position: 1,
    createdAt: 1,
    updatedAt: 1,
    positionUpdatedAt: 1,
    deletedAt: null,
    ...partial,
  };
}
