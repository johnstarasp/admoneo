import { t } from 'i18next';

import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { makeNote } from '@test/support/fixtures';

import { noteMenuActions, type NoteActionHandlers } from '../note-menu';

const handlers = (): jest.Mocked<NoteActionHandlers> => ({
  onTogglePin: jest.fn(),
  onMakeReminder: jest.fn(),
  onToggleArchive: jest.fn(),
  onDelete: jest.fn(),
  onSelect: jest.fn(),
});

describe('noteMenuActions', () => {
  beforeAll(() => initI18n('en'));

  it('a live note: Pin, Make reminder, Archive, Delete (destructive), each with its swipe icon', () => {
    const note = makeNote({ id: 'n1' });
    const actions = noteMenuActions(note, t, handlers());
    expect(actions.map((a) => a.key)).toEqual(['select', 'pin', 'makeReminder', 'archive', 'delete']);
    expect(actions.map((a) => a.destructive)).toEqual([false, false, false, false, true]);
    // The same icons as the swipe actions.
    expect(actions.map((a) => a.icon)).toEqual(['select', 'pin', 'alarm', 'archive', 'trash']);
  });

  it('labels come from the translations', () => {
    const actions = noteMenuActions(makeNote({ id: 'n1' }), t, handlers());
    expect(actions.map((a) => a.label)).toEqual([
      en.selection.select,
      en.notes.pin,
      en.notes.makeReminder,
      en.notes.archive,
      en.actions.delete,
    ]);
  });

  it('a pinned note offers Unpin', () => {
    const [, first] = noteMenuActions(makeNote({ id: 'p', pinned: true, pinnedPosition: 1 }), t, handlers());
    expect(first).toMatchObject({ key: 'unpin', label: en.notes.unpin, icon: 'pin-slash' });
  });

  it('an archived note offers only Unarchive and Delete', () => {
    const actions = noteMenuActions(makeNote({ id: 'a', archived: true }), t, handlers());
    expect(actions.map((a) => a.key)).toEqual(['select', 'unarchive', 'delete']);
    expect(actions[1]).toMatchObject({ label: en.notes.unarchive, icon: 'unarchive' });
  });

  it('each action runs its handler with the note', () => {
    const h = handlers();
    const note = makeNote({ id: 'n1' });
    for (const a of noteMenuActions(note, t, h)) a.onPress();
    expect(h.onTogglePin).toHaveBeenCalledWith(note);
    expect(h.onMakeReminder).toHaveBeenCalledWith(note);
    expect(h.onToggleArchive).toHaveBeenCalledWith(note);
    expect(h.onDelete).toHaveBeenCalledWith(note);
    expect(h.onSelect).toHaveBeenCalledWith(note);
  });
});
