import { act, renderHook, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { notifyChanged } from '@/data/changes';
import type { Note, NoteCategory } from '@/domain/notes';
import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { telemetry } from '@/services/telemetry';
import { loggedEvents } from '@test/support/analytics-guard';
import { makeCategory, makeNote } from '@test/support/fixtures';

import { RETURN_CARRY_MS } from '../constants';
import { useNoteViewModel } from '../use-note-view-model';

let mockStored: Note[] = [];
const mockNotes = {
  getNote: jest.fn((id: string) => Promise.resolve(mockStored.find((n) => n.id === id) ?? null)),
  setKind: jest.fn((_id: string, _kind: 'text' | 'checklist') => Promise.resolve<'ok' | 'tooLong'>('ok')),
  listCategories: jest.fn<Promise<NoteCategory[]>, []>(),
  save: jest.fn(() => Promise.resolve()),
  deleteIfEmpty: jest.fn(() => Promise.resolve(true)),
  pin: jest.fn(() => Promise.resolve()),
  archive: jest.fn(() => Promise.resolve()),
  remove: jest.fn(() => Promise.resolve()),
  createWith: jest.fn((input: Pick<Note, 'kind' | 'title' | 'body' | 'items' | 'categoryId'>) =>
    Promise.resolve(makeNote({ id: 'created', ...input })),
  ),
};
jest.mock('@/services/app-services', () => ({ useServices: () => ({ notes: mockNotes }) }));
const mockListeners = new Map<string, () => void>();
const mockNavigation = {
  addListener: (type: string, cb: () => void) => {
    mockListeners.set(type, cb);
    return () => mockListeners.delete(type);
  },
};
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() }, useNavigation: () => mockNavigation }));
let mockIdCount = 0;
jest.mock('@/domain/ids', () => ({ newId: () => `new${++mockIdCount}` }));

const work = makeCategory({ id: 'work', name: 'Work', position: 2 });
const home = makeCategory({ id: 'home', name: 'Home', position: 1 });
const gone = makeCategory({ id: 'gone', name: 'Gone', deletedAt: 5 });

const fresh = makeNote({ id: 'n1', title: '', body: '' });
const existing = makeNote({ id: 'n2', title: 'Groceries', body: 'Milk', categoryId: 'work' });

const loaded = async (id: string) => {
  const hook = await renderHook(() => useNoteViewModel({ mode: 'existing', id }));
  await waitFor(() => expect(hook.result.current.status).not.toBe('loading'));
  return hook;
};

/** Presses the alert button with this text in the latest native alert. */
const pressAlertButton = async (text: string) => {
  const buttons = (jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? []) as { text?: string; onPress?: () => void }[];
  await act(async () => buttons.find((b) => b.text === text)?.onPress?.());
};

describe('useNoteViewModel', () => {
  beforeAll(() => initI18n('en'));

  beforeEach(() => {
    jest.clearAllMocks();
    mockListeners.clear();
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockStored = [fresh, existing];
    mockIdCount = 0;
    mockNotes.listCategories.mockResolvedValue([work, home, gone]);
  });

  it('loads the note into its fields; a blank note is new', async () => {
    const a = await loaded('n1');
    expect(a.result.current.status).toBe('ready');
    expect(a.result.current.isNew).toBe(true);
    const b = await loaded('n2');
    expect(b.result.current.isNew).toBe(false);
    expect(b.result.current.title).toBe('Groceries');
    expect(b.result.current.body).toBe('Milk');
    expect(b.result.current.category?.id).toBe('work');
    // Live categories only, in their order.
    expect(b.result.current.categories.map((c) => c.id)).toEqual(['home', 'work']);
  });

  it('reports a note that does not exist', async () => {
    const { result } = await loaded('missing');
    expect(result.current.status).toBe('notFound');
  });

  it('leaving a brand-new note with no title and no body calls deleteIfEmpty', async () => {
    const { result } = await loaded('n1');
    await act(() => result.current.leave());
    expect(mockNotes.deleteIfEmpty).toHaveBeenCalledWith('n1');
    expect(mockNotes.save).not.toHaveBeenCalled();
  });

  it('saves the typed text before leaving, and checks for empty only once the save has finished', async () => {
    let finishSave: () => void = () => undefined;
    mockNotes.save.mockImplementationOnce(() => new Promise<void>((resolve) => (finishSave = resolve)));
    const { result } = await loaded('n1');
    await act(async () => result.current.setTitle('Milk'));
    let left: Promise<void> = Promise.resolve();
    await act(async () => {
      left = result.current.leave();
    });
    expect(mockNotes.save).toHaveBeenCalledWith('n1', { title: 'Milk', body: '' });
    expect(mockNotes.deleteIfEmpty).not.toHaveBeenCalled();
    await act(async () => {
      finishSave();
      await left;
    });
    expect(mockNotes.deleteIfEmpty).toHaveBeenCalledWith('n1');
  });

  it('does not drop the note on leaving when saving the typed text failed', async () => {
    mockNotes.save.mockRejectedValueOnce(new Error('disk full'));
    const { result } = await loaded('n1');
    await act(async () => result.current.setTitle('Milk'));
    await act(() => result.current.leave());
    expect(mockNotes.save).toHaveBeenCalledWith('n1', { title: 'Milk', body: '' });
    expect(mockNotes.deleteIfEmpty).not.toHaveBeenCalled();
  });

  it.each([
    ['leaving a blank note (deleteIfEmpty)', 'n1'],
    ['Delete', 'n2'],
  ])('keeps showing the note after %s removes it, while the screen slides away', async (_case, id) => {
    const { result } = await loaded(id);
    // The note disappears from the next query result, as after a tombstone and notifyChanged.
    mockStored = [];
    if (id === 'n1') {
      mockNotes.deleteIfEmpty.mockImplementationOnce(async () => {
        notifyChanged();
        return true;
      });
      await act(() => result.current.leave());
    } else {
      mockNotes.remove.mockImplementationOnce(async () => notifyChanged());
      await act(async () => result.current.deleteNote());
      await pressAlertButton('Delete');
    }
    await waitFor(() => expect(mockNotes.getNote).toHaveBeenCalledTimes(2));
    await act(async () => undefined);
    expect(result.current.status).toBe('ready');
    expect(result.current.title).toBe(id === 'n1' ? '' : 'Groceries');
  });

  it('Archive from the editor archives and pops back', async () => {
    const { result } = await loaded('n2');
    await act(() => result.current.toggleArchive());
    expect(mockNotes.archive).toHaveBeenCalledWith('n2', true);
    expect(router.back).toHaveBeenCalled();
    expect(loggedEvents()).toContainEqual(['note_archived', undefined]);
  });

  it('Unarchive stays in the editor', async () => {
    mockStored = [{ ...existing, archived: true }];
    const { result } = await loaded('n2');
    expect(result.current.archived).toBe(true);
    await act(() => result.current.toggleArchive());
    expect(mockNotes.archive).toHaveBeenCalledWith('n2', false);
    expect(router.back).not.toHaveBeenCalled();
  });

  it('Make reminder saves the typed text first, then opens the Add sheet for this note', async () => {
    const { result } = await loaded('n2');
    await act(async () => result.current.setTitle('Groceries!'));
    await act(() => result.current.makeReminder());
    expect(mockNotes.save).toHaveBeenCalledWith('n2', expect.objectContaining({ title: 'Groceries!' }));
    expect(mockNotes.save.mock.invocationCallOrder[0]).toBeLessThan(jest.mocked(router.push).mock.invocationCallOrder[0]);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/reminder/new', params: { noteId: 'n2' } });
  });

  describe('Make reminder opens one Add sheet per tap', () => {
    it('two quick taps (both before the first save finishes) open one sheet', async () => {
      const { result } = await loaded('n2');
      await act(async () => {
        await Promise.all([result.current.makeReminder(), result.current.makeReminder()]);
      });
      expect(router.push).toHaveBeenCalledTimes(1);
    });

    it('a tap after the push but before the note screen is back in focus opens nothing', async () => {
      const { result } = await loaded('n2');
      await act(() => result.current.makeReminder());
      await act(() => result.current.makeReminder());
      expect(router.push).toHaveBeenCalledTimes(1);
    });

    it('once the note screen is focused again, a tap opens another sheet', async () => {
      const { result } = await loaded('n2');
      await act(() => result.current.makeReminder());
      await act(async () => mockListeners.get('focus')?.());
      await act(() => result.current.makeReminder());
      expect(router.push).toHaveBeenCalledTimes(2);
    });

    it('a failed save opens no sheet and lets the user try again', async () => {
      const { result } = await loaded('n2');
      await act(async () => result.current.setTitle('Groceries!'));
      mockNotes.save.mockRejectedValueOnce(new Error('db'));
      await act(() => result.current.makeReminder());
      expect(router.push).not.toHaveBeenCalled();
      await act(() => result.current.makeReminder());
      expect(router.push).toHaveBeenCalledTimes(1);
    });
  });

  it('Pin pins and logs note_pinned', async () => {
    const { result } = await loaded('n2');
    await act(async () => result.current.togglePin());
    expect(mockNotes.pin).toHaveBeenCalledWith('n2', true);
    expect(loggedEvents()).toContainEqual(['note_pinned', undefined]);
  });

  it('Delete asks first, then removes and pops back', async () => {
    const { result } = await loaded('n2');
    await act(async () => result.current.deleteNote());
    expect(Alert.alert).toHaveBeenCalledWith('Delete note?', '“Groceries” will be deleted.', expect.any(Array));
    expect(mockNotes.remove).not.toHaveBeenCalled();
    await pressAlertButton('Delete');
    expect(mockNotes.remove).toHaveBeenCalledWith('n2');
    expect(router.back).toHaveBeenCalled();
  });

  it('Cancel on the delete confirm keeps the note', async () => {
    const { result } = await loaded('n2');
    await act(async () => result.current.deleteNote());
    await pressAlertButton('Cancel');
    expect(mockNotes.remove).not.toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
  });

  it('choosing a category saves it at once', async () => {
    const { result } = await loaded('n2');
    await act(async () => result.current.setCategory('home'));
    expect(mockNotes.save).toHaveBeenCalledWith('n2', { categoryId: 'home' });
    await act(async () => result.current.setCategory(null));
    expect(mockNotes.save).toHaveBeenCalledWith('n2', { categoryId: null });
  });

  it('a deleted category reads as no category', async () => {
    mockStored = [{ ...existing, categoryId: 'gone' }];
    const { result } = await loaded('n2');
    expect(result.current.category).toBeNull();
  });
  describe('checklist', () => {
    const list = makeNote({
      id: 'c1',
      kind: 'checklist',
      title: 'Shop',
      items: [
        { id: 'a', text: 'Milk', done: false },
        { id: 'b', text: 'Eggs', done: false },
        { id: 'c', text: 'Bread', done: true },
      ],
    });
    const blank = makeNote({ id: 'c2', kind: 'checklist', title: '', items: [] });
    const ids = (items: { id: string }[]) => items.map((i) => i.id);

    beforeEach(() => {
      mockStored = [list, blank];
    });

    it('loads the items and the kind', async () => {
      const { result } = await loaded('c1');
      expect(result.current.kind).toBe('checklist');
      expect(ids(result.current.items)).toEqual(['a', 'b', 'c']);
    });

    it('Return pressed three times on one item adds three items in order and focuses the last (Review Focus 4)', async () => {
      const { result } = await loaded('c1');
      await act(async () => {
        result.current.addItemAfter('a');
        result.current.addItemAfter('a');
        result.current.addItemAfter('a');
      });
      expect(ids(result.current.items)).toEqual(['a', 'new1', 'new2', 'new3', 'b', 'c']);
      expect(result.current.focusItemId).toBe('new3');
    });

    it('saves all the new items in one autosave, 500 ms after the last change', async () => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
      try {
        const { result } = await loaded('c1');
        await act(async () => {
          result.current.addItemAfter('a');
          result.current.addItemAfter('a');
          result.current.addItemAfter('a');
        });
        expect(mockNotes.save).not.toHaveBeenCalled();
        await act(async () => jest.advanceTimersByTime(500));
        expect(mockNotes.save).toHaveBeenCalledTimes(1);
        const saved = (mockNotes.save.mock.calls[0] as unknown[])[1] as { items: { id: string }[] };
        expect(ids(saved.items)).toEqual(['a', 'new1', 'new2', 'new3', 'b', 'c']);
        expect(saved).not.toHaveProperty('body');
      } finally {
        jest.useRealTimers();
      }
    });

    describe('typing right after a Return, before focus has moved', () => {
      it('the letters typed on the item go to the item the Return added', async () => {
        const { result } = await loaded('c1');
        await act(async () => result.current.addItemAfter('a'));
        await act(async () => result.current.editItem('a', 'MilkE'));
        await act(async () => result.current.editItem('a', 'MilkEg'));
        expect(result.current.items.map((i) => [i.id, i.text])).toEqual([
          ['a', 'Milk'],
          ['new1', 'Eg'],
          ['b', 'Eggs'],
          ['c', 'Bread'],
        ]);
      });

      it('works whether or not the field already shows its text without the moved letters', async () => {
        const { result } = await loaded('c1');
        await act(async () => result.current.addItemAfter('a'));
        await act(async () => result.current.editItem('a', 'MilkE'));
        // The field was reset to "Milk" before the next key…
        await act(async () => result.current.editItem('a', 'Milkg'));
        // …or it was not.
        await act(async () => result.current.editItem('a', 'Milkgg'));
        expect(result.current.items.find((i) => i.id === 'new1')?.text).toBe('Egg');
        expect(result.current.items.find((i) => i.id === 'a')?.text).toBe('Milk');
      });

      it('repeated letters typed while the field is reset to its text on every key all reach the new item', async () => {
        const { result } = await loaded('c1');
        await act(async () => result.current.addItemAfter('a'));
        for (const text of ['MilkE', 'Milkg', 'Milkg']) await act(async () => result.current.editItem('a', text));
        expect(result.current.items.find((i) => i.id === 'new1')?.text).toBe('Egg');
        await act(async () => result.current.addItemAfter('b'));
        for (const text of ['Eggsa', 'Eggsa', 'Eggsa']) await act(async () => result.current.editItem('b', text));
        expect(result.current.items.find((i) => i.id === 'new2')?.text).toBe('aaa');
        expect(result.current.items.find((i) => i.id === 'a')?.text).toBe('Milk');
        expect(result.current.items.find((i) => i.id === 'b')?.text).toBe('Eggs');
      });

      it('repeated letters typed while the field keeps them all reach the new item once', async () => {
        const { result } = await loaded('c1');
        await act(async () => result.current.addItemAfter('a'));
        for (const text of ['Milka', 'Milkaa', 'Milkaaa']) await act(async () => result.current.editItem('a', text));
        expect(result.current.items.find((i) => i.id === 'new1')?.text).toBe('aaa');
      });

      it('quick Returns with letters in between add the items in order, each with its own letters', async () => {
        const { result } = await loaded('c1');
        await act(async () => result.current.addItemAfter('a'));
        await act(async () => result.current.editItem('a', 'MilkX'));
        await act(async () => result.current.addItemAfter('a'));
        await act(async () => result.current.editItem('a', 'MilkXY'));
        expect(result.current.items.map((i) => [i.id, i.text])).toEqual([
          ['a', 'Milk'],
          ['new1', 'X'],
          ['new2', 'Y'],
          ['b', 'Eggs'],
          ['c', 'Bread'],
        ]);
        expect(result.current.focusItemId).toBe('new2');
      });

      it('once an item has focus, typing on the old item edits it', async () => {
        const { result } = await loaded('c1');
        await act(async () => result.current.addItemAfter('a'));
        await act(async () => result.current.itemFocused('new1'));
        await act(async () => result.current.itemFocused('a'));
        await act(async () => result.current.editItem('a', 'Milks'));
        expect(result.current.items.find((i) => i.id === 'a')?.text).toBe('Milks');
        expect(result.current.items.find((i) => i.id === 'new1')?.text).toBe('');
      });

      it('an edit that changes the text before the end stays on the item', async () => {
        const { result } = await loaded('c1');
        await act(async () => result.current.addItemAfter('a'));
        await act(async () => result.current.editItem('a', 'Mil'));
        expect(result.current.items.find((i) => i.id === 'a')?.text).toBe('Mil');
        expect(result.current.items.find((i) => i.id === 'new1')?.text).toBe('');
      });

      it('a second later, typing on the old item edits it', async () => {
        const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
        try {
          const { result } = await loaded('c1');
          await act(async () => result.current.addItemAfter('a'));
          now.mockReturnValue(1_000_000 + RETURN_CARRY_MS + 1);
          await act(async () => result.current.editItem('a', 'Milks'));
          expect(result.current.items.find((i) => i.id === 'a')?.text).toBe('Milks');
        } finally {
          now.mockRestore();
        }
      });
    });

    it('a Return on the new item adds after that item', async () => {
      const { result } = await loaded('c1');
      await act(async () => result.current.addItemAfter('a'));
      await act(async () => result.current.itemFocused('new1'));
      await act(async () => result.current.addItemAfter('new1'));
      expect(ids(result.current.items)).toEqual(['a', 'new1', 'new2', 'b', 'c']);
    });

    it('backspace on an empty item removes it and focuses the previous one', async () => {
      const { result } = await loaded('c1');
      await act(async () => result.current.addItemAfter('a'));
      await act(async () => result.current.focusHandled());
      await act(async () => result.current.removeItemIfEmpty('new1'));
      expect(ids(result.current.items)).toEqual(['a', 'b', 'c']);
      expect(result.current.focusItemId).toBe('a');
    });

    it('backspace on an item with text keeps it', async () => {
      const { result } = await loaded('c1');
      await act(async () => result.current.removeItemIfEmpty('b'));
      expect(ids(result.current.items)).toEqual(['a', 'b', 'c']);
      expect(result.current.focusItemId).toBeNull();
    });

    it('ticking moves the item to the end of the done group; unticking to the end of the open group (Ruling 3)', async () => {
      const { result } = await loaded('c1');
      await act(async () => result.current.toggleItem('a'));
      expect(result.current.items.map((i) => [i.id, i.done])).toEqual([
        ['b', false],
        ['c', true],
        ['a', true],
      ]);
      await act(async () => result.current.toggleItem('c'));
      expect(ids(result.current.items)).toEqual(['b', 'c', 'a']);
      await act(async () => result.current.untickAll());
      expect(result.current.items.every((i) => !i.done)).toBe(true);
    });

    it('edits, moves and deletes items', async () => {
      const { result } = await loaded('c1');
      await act(async () => result.current.editItem('a', 'Oat milk'));
      await act(async () => result.current.moveOpenItem(0, 1));
      expect(result.current.items.map((i) => i.text)).toEqual(['Eggs', 'Oat milk', 'Bread']);
      await act(async () => result.current.deleteItem('b'));
      expect(ids(result.current.items)).toEqual(['a', 'c']);
    });

    it('Return on the title focuses the first open item, or adds one to an empty list', async () => {
      const a = await loaded('c1');
      await act(async () => a.result.current.focusFirstItem());
      expect(a.result.current.focusItemId).toBe('a');
      const b = await loaded('c2');
      await act(async () => b.result.current.focusFirstItem());
      expect(ids(b.result.current.items)).toEqual(['new1']);
      expect(b.result.current.focusItemId).toBe('new1');
    });

    it('switching a checklist with a ticked item to text asks first, and Cancel changes nothing', async () => {
      const { result } = await loaded('c1');
      await act(async () => result.current.switchKind());
      expect(Alert.alert).toHaveBeenCalledWith(en.notes.convertToTextTitle, en.notes.convertToTextMessage, expect.any(Array));
      await pressAlertButton(en.actions.cancel);
      expect(mockNotes.setKind).not.toHaveBeenCalled();
      expect(result.current.kind).toBe('checklist');
    });

    it('confirming the switch saves the draft first, converts, and loads the converted note', async () => {
      const { result } = await loaded('c1');
      await act(async () => result.current.editItem('a', 'Oat milk'));
      mockNotes.setKind.mockImplementationOnce(async () => {
        mockStored = [{ ...list, kind: 'text', items: [], body: 'Oat milk\nEggs\nBread' }];
        return 'ok';
      });
      await act(async () => result.current.switchKind());
      await pressAlertButton(en.notes.convert);
      expect(mockNotes.save).toHaveBeenCalledWith('c1', { title: 'Shop', items: expect.any(Array) });
      expect(mockNotes.save.mock.invocationCallOrder[0]).toBeLessThan(mockNotes.setKind.mock.invocationCallOrder[0]);
      expect(mockNotes.setKind).toHaveBeenCalledWith('c1', 'text');
      expect(result.current.kind).toBe('text');
      expect(result.current.body).toBe('Oat milk\nEggs\nBread');
    });

    it('switches at once when nothing is ticked, and text switches to checklist at once', async () => {
      mockStored = [{ ...list, items: list.items.map((i) => ({ ...i, done: false })) }, existing];
      const a = await loaded('c1');
      await act(async () => a.result.current.switchKind());
      expect(Alert.alert).not.toHaveBeenCalled();
      expect(mockNotes.setKind).toHaveBeenCalledWith('c1', 'text');
      const b = await loaded('n2');
      mockNotes.setKind.mockImplementationOnce(async () => {
        mockStored = [{ ...existing, kind: 'checklist', body: '', items: [{ id: 'm', text: 'Milk', done: false }] }];
        return 'ok';
      });
      await act(async () => b.result.current.switchKind());
      expect(mockNotes.setKind).toHaveBeenCalledWith('n2', 'checklist');
      expect(b.result.current.kind).toBe('checklist');
      expect(ids(b.result.current.items)).toEqual(['m']);
      // The loaded result is already stored: nothing is saved again.
      expect(mockNotes.save).not.toHaveBeenCalled();
    });

    it('text too long for a checklist is not converted: the note stays text, unchanged, and an alert says why', async () => {
      mockStored = [existing];
      const { result } = await loaded('n2');
      mockNotes.setKind.mockResolvedValueOnce('tooLong');
      await act(async () => result.current.switchKind());
      expect(mockNotes.setKind).toHaveBeenCalledWith('n2', 'checklist');
      expect(Alert.alert).toHaveBeenCalledWith(en.notes.tooLongForChecklistTitle, en.notes.tooLongForChecklistMessage, [
        { text: en.notes.gotIt },
      ]);
      expect(result.current.kind).toBe('text');
      expect(result.current.body).toBe('Milk');
      expect(result.current.items).toEqual([]);
      expect(mockNotes.save).not.toHaveBeenCalled();
      // Editing works again afterwards.
      await act(async () => result.current.setBody('Milk and eggs'));
      expect(result.current.body).toBe('Milk and eggs');
    });

    it('a title typed while the switch is converting is stored with the new kind; no old-kind fields are written', async () => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
      try {
        mockStored = [existing];
        const { result } = await loaded('n2');
        let finishConvert: () => void = () => undefined;
        mockNotes.setKind.mockImplementationOnce(
          () =>
            new Promise<'ok'>((resolve) => {
              finishConvert = () => {
                mockStored = [{ ...existing, kind: 'checklist', body: '', items: [{ id: 'm', text: 'Milk', done: false }] }];
                resolve('ok');
              };
            }),
        );
        await act(async () => result.current.switchKind());
        expect(mockNotes.setKind).toHaveBeenCalledWith('n2', 'checklist');
        expect(result.current.converting).toBe(true);
        await act(async () => result.current.setTitle('Groceries list'));
        // Body edits wait for the conversion: they would be lost or written into the wrong kind.
        await act(async () => result.current.setBody('Milk\nTea'));
        expect(result.current.body).toBe('Milk');
        // The autosave during the conversion writes the title only.
        await act(async () => jest.advanceTimersByTime(500));
        expect(mockNotes.save).toHaveBeenLastCalledWith('n2', { title: 'Groceries list' });
        await act(async () => finishConvert());
        expect(result.current.converting).toBe(false);
        expect(result.current.kind).toBe('checklist');
        expect(result.current.title).toBe('Groceries list');
        expect(ids(result.current.items)).toEqual(['m']);
        await act(() => result.current.flush());
        const calls = mockNotes.save.mock.calls as unknown as [string, Record<string, unknown>][];
        expect(calls.some(([, patch]) => 'body' in patch)).toBe(false);
      } finally {
        jest.useRealTimers();
      }
    });

    describe('backspace removes an item only when it was empty before the key', () => {
      beforeEach(() => {
        jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
        mockStored = [{ ...list, items: [list.items[0], { id: 'b', text: 'ab', done: false }, list.items[2]] }];
      });
      afterEach(() => jest.useRealTimers());
      const tick = () => act(async () => jest.advanceTimersByTime(16));

      it('Android order (change, then key), "ab": two Backspaces keep the item, a third removes it', async () => {
        const { result } = await loaded('c1');
        await act(async () => {
          result.current.editItem('b', 'a');
          result.current.removeItemIfEmpty('b');
        });
        await tick();
        await act(async () => {
          result.current.editItem('b', '');
          result.current.removeItemIfEmpty('b');
        });
        await tick();
        expect(ids(result.current.items)).toEqual(['a', 'b', 'c']);
        await act(async () => result.current.removeItemIfEmpty('b'));
        expect(ids(result.current.items)).toEqual(['a', 'c']);
        expect(result.current.focusItemId).toBe('a');
      });

      it('iOS order (key, then change), "ab": two Backspaces keep the item, a third removes it', async () => {
        const { result } = await loaded('c1');
        await act(async () => {
          result.current.removeItemIfEmpty('b');
          result.current.editItem('b', 'a');
        });
        await tick();
        await act(async () => {
          result.current.removeItemIfEmpty('b');
          result.current.editItem('b', '');
        });
        await tick();
        expect(ids(result.current.items)).toEqual(['a', 'b', 'c']);
        await act(async () => result.current.removeItemIfEmpty('b'));
        expect(ids(result.current.items)).toEqual(['a', 'c']);
      });

      it('an item emptied with no key (cut, dictation) is removed by one later Backspace', async () => {
        const { result } = await loaded('c1');
        await act(async () => result.current.editItem('b', ''));
        await tick();
        await act(async () => result.current.removeItemIfEmpty('b'));
        expect(ids(result.current.items)).toEqual(['a', 'c']);
      });

      it('a no-op Backspace at the start of the item, then select-all and Backspace, keeps the item', async () => {
        const { result } = await loaded('c1');
        await act(async () => result.current.removeItemIfEmpty('b'));
        await tick();
        await act(async () => {
          result.current.editItem('b', '');
          result.current.removeItemIfEmpty('b');
        });
        await tick();
        expect(ids(result.current.items)).toEqual(['a', 'b', 'c']);
      });
    });

    describe('a newline typed or pasted into an item (a hardware Return, or a paste) acts as one Return', () => {
      beforeEach(() => {
        jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
      });
      afterEach(() => jest.useRealTimers());
      const tick = () => act(async () => jest.advanceTimersByTime(16));
      const texts = (items: { id: string; text: string }[]) => items.map((i) => `${i.id}:${i.text}`);

      it('a newline in a change alone adds one item after it and focuses it', async () => {
        const { result } = await loaded('c1');
        await act(async () => result.current.editItem('b', 'Eggs\n'));
        expect(texts(result.current.items)).toEqual(['a:Milk', 'b:Eggs', 'new1:', 'c:Bread']);
        expect(result.current.focusItemId).toBe('new1');
      });

      it('a newline inside the text keeps the part before it and moves the part after it to the new item', async () => {
        const { result } = await loaded('c1');
        await act(async () => result.current.editItem('b', 'Eg\ngs'));
        expect(texts(result.current.items)).toEqual(['a:Milk', 'b:Eg', 'new1:gs', 'c:Bread']);
      });

      it('a newline and a submit from the same key press (same tick) add one item, in either order', async () => {
        const { result } = await loaded('c1');
        await act(async () => {
          result.current.editItem('b', 'Eggs\n');
          result.current.addItemAfter('b');
        });
        expect(texts(result.current.items)).toEqual(['a:Milk', 'b:Eggs', 'new1:', 'c:Bread']);
        await tick();
        await act(async () => {
          result.current.addItemAfter('a');
          result.current.editItem('a', 'Mi\nlk');
        });
        expect(texts(result.current.items)).toEqual(['a:Mi', 'new2:lk', 'b:Eggs', 'new1:', 'c:Bread']);
        expect(result.current.focusItemId).toBe('new2');
      });

      it('a submit in a later tick is another Return and adds another item (after the one just added)', async () => {
        const { result } = await loaded('c1');
        await act(async () => result.current.editItem('b', 'Eggs\n'));
        await tick();
        await act(async () => result.current.addItemAfter('b'));
        expect(ids(result.current.items)).toEqual(['a', 'b', 'new1', 'new2', 'c']);
      });

      it('three newlines from one item before focus moves add three items in order and focus the last (Review Focus 4)', async () => {
        const { result } = await loaded('c1');
        await act(async () => result.current.editItem('a', 'Milk\n'));
        await tick();
        await act(async () => result.current.editItem('a', 'Milk\n'));
        await tick();
        await act(async () => result.current.editItem('a', 'Milk\n'));
        expect(ids(result.current.items)).toEqual(['a', 'new1', 'new2', 'new3', 'b', 'c']);
        expect(result.current.focusItemId).toBe('new3');
      });

      it('pasting "a\\nb" into an empty item gives items "a" and "b"', async () => {
        mockStored = [{ ...list, items: [{ id: 'e', text: '', done: false }] }];
        const { result } = await loaded('c1');
        await act(async () => result.current.editItem('e', 'a\nb'));
        expect(texts(result.current.items)).toEqual(['e:a', 'new1:b']);
      });

      it('more lines after the first go into the new item on one line', async () => {
        mockStored = [{ ...list, items: [{ id: 'e', text: '', done: false }] }];
        const { result } = await loaded('c1');
        await act(async () => result.current.editItem('e', 'a\nb\r\nc'));
        expect(texts(result.current.items)).toEqual(['e:a', 'new1:b c']);
      });
    });

    it('backspace focuses the previous item as shown (same group), not as stored', async () => {
      mockStored = [
        {
          ...list,
          items: [
            { id: 'oa', text: 'A', done: false },
            { id: 'db', text: 'B', done: true },
            { id: 'oc', text: '', done: false },
          ],
        },
      ];
      const { result } = await loaded('c1');
      await act(async () => result.current.removeItemIfEmpty('oc'));
      expect(ids(result.current.items)).toEqual(['oa', 'db']);
      expect(result.current.focusItemId).toBe('oa');
    });

    it('backspace on an empty first item removes it and moves focus to the title', async () => {
      mockStored = [{ ...list, items: [{ id: 'x', text: '', done: false }, ...list.items] }];
      const { result } = await loaded('c1');
      await act(async () => result.current.removeItemIfEmpty('x'));
      expect(ids(result.current.items)).toEqual(['a', 'b', 'c']);
      expect(result.current.focusItemId).toBeNull();
      expect(result.current.focusTitleRequested).toBe(true);
      await act(async () => result.current.focusHandled());
      expect(result.current.focusTitleRequested).toBe(false);
    });

    it('backspace on an empty first done item does not jump into the open items', async () => {
      mockStored = [{ ...list, items: [...list.items.slice(0, 2), { id: 'y', text: '', done: true }, list.items[2]] }];
      const { result } = await loaded('c1');
      await act(async () => result.current.removeItemIfEmpty('y'));
      expect(ids(result.current.items)).toEqual(['a', 'b', 'c']);
      expect(result.current.focusItemId).toBeNull();
      expect(result.current.focusTitleRequested).toBe(true);
    });

    it('a full checklist (500 items) adds nothing and asks for no focus', async () => {
      const full = Array.from({ length: 500 }, (_, i) => ({ id: `i${i}`, text: `${i}`, done: false }));
      mockStored = [{ ...list, items: full }];
      const { result } = await loaded('c1');
      await act(async () => {
        result.current.addItemAfter('i0');
        result.current.addItemAfter(null);
      });
      expect(result.current.items).toHaveLength(500);
      expect(result.current.focusItemId).toBeNull();
    });

    it('quick Returns at 499 items add exactly one item and focus it', async () => {
      const almost = Array.from({ length: 499 }, (_, i) => ({ id: `i${i}`, text: `${i}`, done: false }));
      mockStored = [{ ...list, items: almost }];
      const { result } = await loaded('c1');
      await act(async () => {
        result.current.addItemAfter('i0');
        result.current.addItemAfter('i0');
      });
      expect(result.current.items).toHaveLength(500);
      expect(result.current.focusItemId).toBe('new1');
      expect(result.current.items[1].id).toBe('new1');
    });

    it('leaving a checklist whose items are all blank deletes the note', async () => {
      const { result } = await loaded('c2');
      expect(result.current.isNew).toBe(true);
      await act(async () => result.current.addItemAfter(null));
      await act(async () => result.current.editItem('new1', '   '));
      await act(() => result.current.leave());
      expect(mockNotes.save).toHaveBeenCalledWith('c2', { title: '', items: [{ id: 'new1', text: '   ', done: false }] });
      expect(mockNotes.deleteIfEmpty).toHaveBeenCalledWith('c2');
    });
  });

  describe('a new note (not stored until Save)', () => {
    const fresh = async (categoryId: string | null = null) => {
      const hook = await renderHook(() => useNoteViewModel({ mode: 'new', categoryId }));
      await waitFor(() => expect(hook.result.current.categories).toHaveLength(2));
      return hook;
    };
    /** No service method that writes was called. */
    const expectNothingWritten = () => {
      for (const method of ['save', 'createWith', 'setKind', 'deleteIfEmpty', 'pin', 'archive', 'remove'] as const) {
        expect(mockNotes[method]).not.toHaveBeenCalled();
      }
    };

    it('starts ready as an empty text note, in the given category, reading nothing from the store', async () => {
      const { result } = await renderHook(() => useNoteViewModel({ mode: 'new', categoryId: 'work' }));
      expect(result.current.status).toBe('ready');
      expect(result.current).toMatchObject({ isNewNote: true, isNew: true, kind: 'text', title: '', body: '', pinned: false });
      await waitFor(() => expect(result.current.category?.id).toBe('work'));
      expect(mockNotes.getNote).not.toHaveBeenCalled();
    });

    it('an existing note is not a new note', async () => {
      const { result } = await loaded('n2');
      expect(result.current.isNewNote).toBe(false);
      expect(result.current.canSave).toBe(false);
    });

    it('writes nothing while typing, on flush or on leaving', async () => {
      jest.useFakeTimers();
      try {
        const { result } = await fresh();
        await act(async () => result.current.setTitle('Milk'));
        await act(async () => result.current.setBody('Eggs'));
        await act(async () => jest.advanceTimersByTime(10_000));
        await act(() => result.current.flush());
        await act(() => result.current.leave());
        expectNothingWritten();
      } finally {
        jest.useRealTimers();
      }
    });

    it('can be saved once it has a title (or other text), not while empty', async () => {
      const { result } = await fresh();
      expect(result.current.canSave).toBe(false);
      await act(async () => result.current.setTitle('   '));
      expect(result.current.canSave).toBe(false);
      await act(async () => result.current.setTitle('Milk'));
      expect(result.current.canSave).toBe(true);
    });

    it('Save closes at once; the note is written once, when the screen is removed, with the draft and category', async () => {
      const { result } = await fresh('work');
      await act(async () => result.current.setTitle('Shop'));
      await act(async () => result.current.setBody('Milk'));
      expect(loggedEvents()).toEqual([]);
      await act(async () => {
        result.current.saveNew();
        result.current.saveNew();
      });
      // Nothing is written while the screen is still up: the list updates only after the pop (Android crashed when
      // the list update and the pop landed in the same frame).
      expect(router.back).toHaveBeenCalledTimes(1);
      expect(mockNotes.createWith).not.toHaveBeenCalled();
      expect(result.current.canSave).toBe(false);
      await act(() => result.current.leave());
      await act(() => result.current.leave());
      expect(mockNotes.createWith).toHaveBeenCalledTimes(1);
      expect(mockNotes.createWith).toHaveBeenCalledWith({ kind: 'text', title: 'Shop', body: 'Milk', items: [], categoryId: 'work' });
      expect(loggedEvents()).toEqual([['note_created', { kind: 'text' }]]);
      expect(router.back).toHaveBeenCalledTimes(1);
      expect(mockNotes.save).not.toHaveBeenCalled();
    });

    it('Save stores the category chosen on the screen', async () => {
      const { result } = await fresh('work');
      await act(async () => result.current.setCategory('home'));
      expect(result.current.category?.id).toBe('home');
      await act(async () => result.current.setTitle('Shop'));
      await act(async () => result.current.saveNew());
      await act(() => result.current.leave());
      expect(mockNotes.createWith).toHaveBeenCalledWith(expect.objectContaining({ categoryId: 'home' }));
      expect(mockNotes.save).not.toHaveBeenCalled();
    });

    it('a category deleted while the editor was open is not stored', async () => {
      const { result } = await fresh('gone');
      expect(result.current.category).toBeNull();
      await act(async () => result.current.setTitle('Shop'));
      await act(async () => result.current.saveNew());
      await act(() => result.current.leave());
      expect(mockNotes.createWith).toHaveBeenCalledWith(expect.objectContaining({ categoryId: null }));
    });

    it('text that reaches the fields after Save (a late keyboard commit) is stored too', async () => {
      const { result } = await fresh();
      await act(async () => result.current.setTitle('Shop'));
      await act(async () => result.current.saveNew());
      await act(async () => result.current.setTitle('Shopping'));
      await act(() => result.current.leave());
      expect(mockNotes.createWith).toHaveBeenCalledWith(expect.objectContaining({ title: 'Shopping' }));
    });

    it('a failed write after the screen has gone is reported, without note_created', async () => {
      const capture = jest.spyOn(telemetry, 'captureException').mockImplementation(() => undefined);
      mockNotes.createWith.mockRejectedValueOnce(new Error('disk full'));
      const { result } = await fresh();
      await act(async () => result.current.setTitle('Shop'));
      await act(async () => result.current.saveNew());
      await act(() => result.current.leave());
      expect(capture).toHaveBeenCalledWith(expect.any(Error), { op: 'note.createWith' });
      expect(loggedEvents()).toEqual([]);
      capture.mockRestore();
    });

    it('Save does nothing for an empty draft', async () => {
      const { result } = await fresh();
      await act(async () => result.current.saveNew());
      await act(() => result.current.leave());
      expect(mockNotes.createWith).not.toHaveBeenCalled();
      expect(router.back).not.toHaveBeenCalled();
    });

    it('Discard never stores the note, even after Save was pressed', async () => {
      const { result } = await fresh();
      await act(async () => result.current.setTitle('Shop'));
      await act(async () => result.current.saveNew());
      await act(async () => result.current.discardNew());
      await act(() => result.current.leave());
      expect(mockNotes.createWith).not.toHaveBeenCalled();
      expect(loggedEvents()).toEqual([]);
    });

    it('Cancel closes a new note once, and does nothing after Save has closed it', async () => {
      const { result } = await fresh();
      await act(async () => result.current.cancelNew());
      expect(router.back).toHaveBeenCalledTimes(1);
      jest.mocked(router.back).mockClear();
      await act(async () => result.current.setTitle('Shop'));
      await act(async () => result.current.saveNew());
      await act(async () => result.current.cancelNew());
      expect(router.back).toHaveBeenCalledTimes(1);
    });

    it('converts text to a checklist and back in memory, without the store', async () => {
      const { result } = await fresh();
      await act(async () => result.current.setBody('Milk\nEggs'));
      await act(async () => result.current.switchKind());
      expect(result.current.kind).toBe('checklist');
      expect(result.current.items.map((i) => [i.text, i.done])).toEqual([
        ['Milk', false],
        ['Eggs', false],
      ]);
      expect(result.current.body).toBe('');
      await act(async () => result.current.editItem(result.current.items[1].id, 'Bread'));
      await act(async () => result.current.switchKind());
      expect(result.current.kind).toBe('text');
      expect(result.current.body).toBe('Milk\nBread');
      expect(result.current.items).toEqual([]);
      expectNothingWritten();
    });

    it('a text too long for a checklist stays text and says why', async () => {
      const { result } = await fresh();
      const tooMany = Array.from({ length: 501 }, (_, i) => `line ${i}`).join('\n');
      await act(async () => result.current.setBody(tooMany));
      await act(async () => result.current.switchKind());
      expect(result.current.kind).toBe('text');
      expect(result.current.body).toBe(tooMany);
      expect(Alert.alert).toHaveBeenCalledWith(en.notes.tooLongForChecklistTitle, en.notes.tooLongForChecklistMessage, [
        { text: en.notes.gotIt },
      ]);
      expectNothingWritten();
    });

    it('a checklist with ticked items asks before becoming text, in memory', async () => {
      const { result } = await fresh();
      await act(async () => result.current.setBody('Milk'));
      await act(async () => result.current.switchKind());
      await act(async () => result.current.toggleItem(result.current.items[0].id));
      await act(async () => result.current.switchKind());
      expect(result.current.kind).toBe('checklist');
      await pressAlertButton(en.notes.convert);
      expect(result.current.kind).toBe('text');
      expect(result.current.body).toBe('Milk');
      expectNothingWritten();
    });

    it('after converting, Save stores a checklist with its items', async () => {
      const { result } = await fresh();
      await act(async () => result.current.setTitle('Shop'));
      await act(async () => result.current.switchKind());
      await act(async () => result.current.focusFirstItem());
      const first = result.current.items[0].id;
      await act(async () => result.current.editItem(first, 'Milk'));
      await act(async () => result.current.saveNew());
      await act(() => result.current.leave());
      expect(mockNotes.createWith).toHaveBeenCalledWith({
        kind: 'checklist',
        title: 'Shop',
        body: '',
        items: [{ id: first, text: 'Milk', done: false }],
        categoryId: null,
      });
      expect(loggedEvents()).toEqual([['note_created', { kind: 'checklist' }]]);
    });

    it('keeps the checklist rules: a newline splits the item, Backspace on an empty item removes it', async () => {
      const { result } = await fresh();
      await act(async () => result.current.switchKind());
      await act(async () => result.current.addItemAfter(null));
      const first = result.current.items[0].id;
      await act(async () => result.current.editItem(first, 'Milk\nEggs'));
      expect(result.current.items.map((i) => i.text)).toEqual(['Milk', 'Eggs']);
      const second = result.current.items[1].id;
      await act(async () => result.current.editItem(second, ''));
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
      await act(async () => result.current.removeItemIfEmpty(second));
      expect(result.current.items.map((i) => i.text)).toEqual(['Milk']);
      expect(result.current.focusItemId).toBe(first);
      expectNothingWritten();
    });

    it('offers no reminder and no pin until saved', async () => {
      const { result } = await fresh();
      await act(async () => result.current.setTitle('Shop'));
      await act(() => result.current.makeReminder());
      await act(async () => result.current.togglePin());
      expect(router.push).not.toHaveBeenCalled();
      expectNothingWritten();
    });
  });
});
