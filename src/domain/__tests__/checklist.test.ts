import {
  addItemAfter,
  editItem,
  hasTickedItems,
  itemsToText,
  moveOpenItem,
  noteReminderState,
  reminderPrefillFrom,
  removeItem,
  textToItems,
  tickOutcome,
  toggleItem,
  untickAll,
} from '../checklist';
import type { ChecklistItem, Note } from '../notes';
import type { Occurrence, Reminder } from '../types';

const item = (id: string, done = false, text = id): ChecklistItem => ({ id, text, done });
const ids = (items: ChecklistItem[]) => items.map((i) => i.id);

describe('checklist operations', () => {
  it('toggleItem moves a ticked item to the end of the done group and an unticked one to the end of the open group', () => {
    const items = [item('a'), item('b'), item('c', true), item('d', true)];
    expect(ids(toggleItem(items, 'a'))).toEqual(['b', 'c', 'd', 'a']);
    expect(toggleItem(items, 'a').at(-1)?.done).toBe(true);
    expect(ids(toggleItem(items, 'c'))).toEqual(['a', 'b', 'c', 'd']);
    expect(toggleItem(items, 'c').map((i) => i.done)).toEqual([false, false, false, true]);
    expect(ids(toggleItem(items, 'd'))).toEqual(['a', 'b', 'd', 'c']);
    expect(toggleItem(items, 'zzz')).toBe(items);
  });

  it('addItemAfter inserts after the given open item, null appends to the open group', () => {
    const items = [item('a'), item('b'), item('c', true)];
    expect(ids(addItemAfter(items, 'a', 'n'))).toEqual(['a', 'n', 'b', 'c']);
    expect(ids(addItemAfter(items, null, 'n'))).toEqual(['a', 'b', 'n', 'c']);
    expect(addItemAfter(items, null, 'n')[2]).toEqual({ id: 'n', text: '', done: false });
  });

  it('addItemAfter does nothing at 500 items', () => {
    const full = Array.from({ length: 500 }, (_, i) => item(`i${i}`));
    expect(addItemAfter(full, null, 'n')).toBe(full);
  });

  it('removeItem, editItem (sliced) and untickAll', () => {
    const items = [item('a'), item('b', true)];
    expect(ids(removeItem(items, 'a'))).toEqual(['b']);
    expect(editItem(items, 'a', 'x'.repeat(600))[0].text).toHaveLength(500);
    expect(untickAll(items).every((i) => !i.done)).toBe(true);
    expect(hasTickedItems(items)).toBe(true);
    expect(hasTickedItems(untickAll(items))).toBe(false);
  });

  it('moveOpenItem reorders within the open group and leaves done items alone', () => {
    expect(ids(moveOpenItem([item('a'), item('b'), item('c', true)], 0, 1))).toEqual(['b', 'a', 'c']);
  });
});

describe('text <-> checklist', () => {
  const mk = () => {
    let n = 0;
    return () => `id${n++}`;
  };
  it('textToItems keeps one trimmed item per non-blank line and strips a bullet', () => {
    expect(textToItems('Milk\n\n• Eggs\n- Καφές \n', mk())!.map((i) => i.text)).toEqual(['Milk', 'Eggs', 'Καφές']);
  });
  it('itemsToText joins the texts', () => {
    expect(itemsToText(textToItems('Milk\n\n• Eggs\n- Καφές \n', mk())!)).toBe('Milk\nEggs\nΚαφές');
  });
  it('round trips every non-blank line', () => {
    const body = 'one\n\ntwo words\n  three  ';
    expect(itemsToText(textToItems(body, mk())!)).toBe('one\ntwo words\nthree');
  });
  it('takes exactly 500 lines as 500 items', () => {
    const body = Array.from({ length: 500 }, (_, i) => `l${i}`).join('\n');
    expect(textToItems(body, mk())).toHaveLength(500);
  });
  it('refuses (null) a body that would make more than 500 items, instead of dropping lines', () => {
    const body = Array.from({ length: 501 }, (_, i) => `l${i}`).join('\n');
    expect(textToItems(body, mk())).toBeNull();
    // Blank lines do not count.
    expect(textToItems(`${body.split('\n').slice(1).join('\n\n')}\n\n`, mk())).toHaveLength(500);
  });
  it('splits a long line at the last space within 500 characters, losing no text', () => {
    // 239 words of 4 letters, then one of 5: 1 200 characters, single spaces.
    const line = [...Array.from({ length: 239 }, () => 'abcd'), 'abcde'].join(' ');
    expect(line).toHaveLength(1200);
    const items = textToItems(`- ${line}`, mk())!;
    expect(items).toHaveLength(3);
    expect(items.every((i) => i.text.length > 0 && i.text.length <= 500)).toBe(true);
    expect(items.every((i) => i.text === i.text.trim())).toBe(true);
    expect(items.map((i) => i.text).join(' ')).toBe(line);
    expect(new Set(items.map((i) => i.id)).size).toBe(3);
  });
  it('breaks a long line without spaces hard at 500 characters', () => {
    const line = 'x'.repeat(600);
    const items = textToItems(`Milk\n${line}\n\n• Eggs`, mk())!;
    expect(items.map((i) => i.text.length)).toEqual([4, 500, 100, 4]);
    expect(items[1].text + items[2].text).toBe(line);
  });
  it('splits long Greek text the same way', () => {
    const line = Array.from({ length: 150 }, (_, i) => (i % 2 ? 'καφές' : 'ψωμί')).join(' ');
    expect(line.length).toBeGreaterThan(500);
    const items = textToItems(`• ${line}`, mk())!;
    expect(items).toHaveLength(2);
    expect(items.every((i) => i.text.length <= 500 && i.text.length > 0)).toBe(true);
    expect(items.map((i) => i.text).join(' ')).toBe(line);
  });
  it('counts the pieces of long lines toward the 500-item limit', () => {
    const body = [...Array.from({ length: 499 }, (_, i) => `l${i}`), 'y'.repeat(501)].join('\n');
    expect(textToItems(body, mk())).toBeNull();
  });
});

describe('reminderPrefillFrom', () => {
  const note = (o: Partial<Note>): Note => ({
    id: 'n', kind: 'text', title: '', body: '', items: [], categoryId: null, pinned: false, archived: false,
    position: 0, pinnedPosition: null, createdAt: 0, updatedAt: 0, positionUpdatedAt: 0, pinUpdatedAt: 0, deletedAt: null, searchText: '', ...o,
  });
  it('uses the title and the body for a titled text note', () => {
    expect(reminderPrefillFrom(note({ title: 'Call', body: ' details ' }))).toEqual({ title: 'Call', note: 'details' });
  });
  it('uses the first open item and a bullet list for an untitled checklist', () => {
    const items = [item('x', true, 'Done'), item('1', false, 'Buy milk'), item('2', false, 'Eggs')];
    expect(reminderPrefillFrom(note({ kind: 'checklist', items }))).toEqual({ title: 'Buy milk', note: '• Buy milk\n• Eggs' });
  });
  it('cuts a 300-character title to 200', () => {
    expect(reminderPrefillFrom(note({ title: 'a'.repeat(300) })).title).toHaveLength(200);
  });
  it('gives a null note for an empty body', () => {
    expect(reminderPrefillFrom(note({ title: 'T' })).note).toBeNull();
  });
});

describe('noteReminderState', () => {
  const reminder = (status: Reminder['status']): Reminder => ({ status }) as Reminder;
  const occ = (status: Occurrence['status'], fireAt: number, completedAt: number | null = null): Occurrence =>
    ({ status, fireAt, completedAt }) as Occurrence;
  it('is upcoming at the earliest pending fireAt', () => {
    expect(noteReminderState(reminder('active'), [occ('pending', 300), occ('pending', 200), occ('done', 100, 100)])).toEqual({ kind: 'upcoming', at: 200 });
  });
  it('is done or missed from the latest settled occurrence', () => {
    expect(noteReminderState(reminder('completed'), [occ('missed', 100), occ('done', 150, 180)])).toEqual({ kind: 'done', at: 180 });
    expect(noteReminderState(reminder('active'), [occ('done', 100, 100), occ('missed', 200), occ('skipped', 300)])).toEqual({ kind: 'missed', at: 200 });
  });
  it('is stopped when the reminder is stopped', () => {
    expect(noteReminderState(reminder('stopped'), [occ('pending', 1)])).toEqual({ kind: 'stopped', at: null });
  });
  it('is none without a pending or settled occurrence', () => {
    expect(noteReminderState(reminder('active'), [occ('skipped', 1)])).toEqual({ kind: 'none', at: null });
  });
});

describe('tickOutcome', () => {
  it('ticking an open item while others stay open is a tick', () => {
    expect(tickOutcome([item('a'), item('b'), item('c', true)], 'a')).toBe('tick');
  });
  it('ticking the last open item is the last one', () => {
    expect(tickOutcome([item('a'), item('b', true)], 'a')).toBe('last');
  });
  it('unticking a done item is an untick', () => {
    expect(tickOutcome([item('a'), item('b', true)], 'b')).toBe('untick');
  });
  it('an unknown id is nothing', () => {
    expect(tickOutcome([item('a')], 'zz')).toBeNull();
  });
});
