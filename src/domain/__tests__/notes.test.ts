import type { TFunction } from 'i18next';

import {
  arrangeNotes,
  categoryDisplayName,
  checklistProgress,
  displayTitle,
  isEmptyNote,
  needsRenumber,
  normalizeForSearch,
  positionBetween,
  previewLine,
  searchTextOf,
  type Note,
  type NoteCategory,
  type NotesFilter,
  type NotesSort,
} from '../notes';
import { DEFAULT_CATEGORIES } from '../notes-constants';

const withSearchText = (n: Note, given: string | undefined): Note => ({ ...n, searchText: given ?? searchTextOf(n) });

const note = (id: string, o: Partial<Note> = {}): Note => withSearchText({
  id,
  kind: 'text',
  title: id,
  body: '',
  items: [],
  categoryId: null,
  pinned: false,
  archived: false,
  position: 0,
  pinnedPosition: null,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  searchText: '',
  ...o,
}, o.searchText);

describe('search uses the stored search text', () => {
  it('finds a note by its stored searchText instead of re-normalizing the content', () => {
    const stored = note('s1', { title: 'zzz', searchText: 'ανανας' });
    expect(arrangeNotes([stored], { sort: 'manual', filter: { kind: 'all' }, query: 'ανα', validCategoryIds: new Set() }).rest).toHaveLength(1);
    expect(arrangeNotes([stored], { sort: 'manual', filter: { kind: 'all' }, query: 'zzz', validCategoryIds: new Set() }).rest).toHaveLength(0);
  });
  it('falls back to the content when no searchText is carried', () => {
    const bare = note('s2', { title: 'Καφές' });
    delete (bare as { searchText?: string }).searchText;
    expect(arrangeNotes([bare], { sort: 'manual', filter: { kind: 'all' }, query: 'καφες', validCategoryIds: new Set() }).rest).toHaveLength(1);
  });
});

const valid = new Set(['c1', 'c2']);
const run = (
  notes: Note[],
  o: { sort?: NotesSort; filter?: NotesFilter; query?: string } = {},
) =>
  arrangeNotes(notes, {
    sort: o.sort ?? 'manual',
    filter: o.filter ?? { kind: 'all' },
    query: o.query ?? '',
    validCategoryIds: valid,
  });
const ids = (ns: Note[]) => ns.map((n) => n.id);

describe('normalizeForSearch', () => {
  it('ignores case, accents and final sigma', () => {
    expect(normalizeForSearch('Καφές')).toBe(normalizeForSearch('ΚΑΦΕΣ'));
    expect(normalizeForSearch('ΚΑΦΕΣ')).toBe(normalizeForSearch('καφες'));
    expect(normalizeForSearch('Crème')).toBe('creme');
  });
});

describe('searchTextOf', () => {
  it('joins normalized title, body and item texts', () => {
    const n = note('a', { title: 'Crème', body: 'Καφές', items: [{ id: 'i', text: 'Milk', done: false }] });
    expect(searchTextOf(n)).toBe('creme καφεσ milk');
  });
});

describe('arrangeNotes', () => {
  it('shows archived notes only under the archived filter, never pinned', () => {
    const ns = [note('a', { archived: true, pinned: true, pinnedPosition: 1 }), note('b')];
    expect(ids(run(ns).rest)).toEqual(['b']);
    expect(run(ns).pinned).toEqual([]);
    const r = run(ns, { filter: { kind: 'archived' } });
    expect(ids(r.rest)).toEqual(['a']);
    expect(r.pinned).toEqual([]);
  });

  it('none filter includes null and unknown categories', () => {
    const ns = [note('a'), note('b', { categoryId: 'gone' }), note('c', { categoryId: 'c1' })];
    expect(ids(run(ns, { filter: { kind: 'none' } }).rest).sort()).toEqual(['a', 'b']);
  });

  it('category filter keeps only that category', () => {
    const ns = [note('a', { categoryId: 'c1' }), note('b', { categoryId: 'c2' })];
    expect(ids(run(ns, { filter: { kind: 'category', id: 'c1' } }).rest)).toEqual(['a']);
  });

  it('sorts pinned by pinnedPosition and rest by the sort with id tie-break', () => {
    const ns = [
      note('p2', { pinned: true, pinnedPosition: 2 }),
      note('p1', { pinned: true, pinnedPosition: 1 }),
      note('x', { position: 2, createdAt: 10 }),
      note('y', { position: 1, createdAt: 20 }),
      note('z', { position: 1, createdAt: 20 }),
    ];
    expect(ids(run(ns).pinned)).toEqual(['p1', 'p2']);
    expect(ids(run(ns).rest)).toEqual(['y', 'z', 'x']);
    expect(ids(run(ns, { sort: 'newest' }).rest)).toEqual(['y', 'z', 'x']);
    expect(ids(run(ns, { sort: 'oldest' }).rest)).toEqual(['x', 'y', 'z']);
  });

  it('query matches anywhere inside words in title, body or items, on top of the filter', () => {
    const ns = [
      note('a', { title: 'Shopping', categoryId: 'c1' }),
      note('b', { title: 'x', body: 'buy Καφές today', categoryId: 'c1' }),
      note('c', { title: 'x', items: [{ id: 'i', text: 'Crème fraiche', done: false }], categoryId: 'c2' }),
      note('d', { title: 'unshopping' }),
    ];
    expect(ids(run(ns, { query: 'shop' }).rest)).toEqual(['a', 'd']);
    expect(ids(run(ns, { query: 'hopp' }).rest)).toEqual(['a', 'd']);
    expect(ids(run(ns, { query: 'ΚΑΦΕΣ' }).rest)).toEqual(['b']);
    expect(ids(run(ns, { query: 'creme fr' }).rest)).toEqual(['c']);
    expect(ids(run(ns, { query: 'creme', filter: { kind: 'category', id: 'c1' } }).rest)).toEqual([]);
    expect(ids(run(ns, { query: '  ' }).rest)).toHaveLength(4);
  });

  it('finds text in the middle of a word, in English and in Greek (accents and final sigma ignored)', () => {
    const ns = [
      note('e', { title: 'Reply to the email' }),
      note('g', { title: 'Γράμματα', body: 'Πλήρωσε τον λογαριασμό της ΔΕΗ' }),
      note('k', { title: 'x', items: [{ id: 'i', text: 'Αγόρασε καφές', done: false }] }),
    ];
    expect(ids(run(ns, { query: 'mail' }).rest)).toEqual(['e']);
    expect(ids(run(ns, { query: 'ΜΜΑΤ' }).rest)).toEqual(['g']);
    expect(ids(run(ns, { query: 'ριασμ' }).rest)).toEqual(['g']);
    expect(ids(run(ns, { query: 'φες' }).rest)).toEqual(['k']);
    expect(ids(run(ns, { query: 'αφεσ γορ' }).rest)).toEqual(['k']);
    expect(ids(run(ns, { query: 'mail γραμ' }).rest)).toEqual([]);
  });
});

describe('positionBetween', () => {
  it('picks a position between neighbours', () => {
    expect(positionBetween(null, null)).toBe(1);
    expect(positionBetween(null, 5)).toBe(4);
    expect(positionBetween(5, null)).toBe(6);
    expect(positionBetween(1, 2)).toBe(1.5);
  });
});

describe('needsRenumber', () => {
  it('flags positions that are too close', () => {
    expect(needsRenumber([1, 1 + 5e-7])).toBe(true);
    expect(needsRenumber([1, 2])).toBe(false);
  });
});

describe('displayTitle / previewLine', () => {
  it('falls back from title to body line to item text', () => {
    const item = { id: 'i', text: 'Milk', done: false };
    expect(displayTitle(note('a', { title: 'T' }))).toBe('T');
    expect(displayTitle({ title: ' ', body: '\n  first \nsecond', items: [item] })).toBe('first');
    expect(displayTitle({ title: '', body: '', items: [item] })).toBe('Milk');
    expect(displayTitle({ title: '', body: '', items: [] })).toBe('');
  });

  it('previews the first body line after the title, else items', () => {
    const item = { id: 'i', text: 'Milk', done: false };
    expect(previewLine({ title: 'T', body: 'one\ntwo', items: [] })).toBe('one');
    expect(previewLine({ title: '', body: 'one\ntwo', items: [] })).toBe('two');
    expect(previewLine({ title: 'T', body: '', items: [item] })).toBe('Milk');
  });
});

describe('categoryDisplayName', () => {
  const cat = (o: Partial<NoteCategory>): NoteCategory => ({
    id: 'c',
    name: null,
    defaultKey: null,
    color: 'grey',
    icon: 'note',
    position: 0,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    ...o,
  });
  const t = ((k: string) => `T:${k}`) as unknown as TFunction;

  it('uses the name, else the translated default, else empty', () => {
    expect(categoryDisplayName(cat({ name: 'Mine', defaultKey: 'work' }), t)).toBe('Mine');
    expect(categoryDisplayName(cat({ defaultKey: 'work' }), t)).toBe('T:categories.defaults.work');
    expect(categoryDisplayName(cat({}), t)).toBe('');
  });
});

describe('DEFAULT_CATEGORIES', () => {
  it('lists the five defaults in order', () => {
    expect(DEFAULT_CATEGORIES.map((c) => c.id)).toEqual([
      'default-general',
      'default-groceries',
      'default-personal',
      'default-work',
      'default-ideas',
    ]);
  });
});

describe('isEmptyNote / checklist preview', () => {
  const it1 = (text: string, done = false) => ({ id: text || 'blank', text, done });
  it('is empty only when title, body and every item are blank', () => {
    expect(isEmptyNote({ title: ' ', body: '\n', items: [it1('  ')] })).toBe(true);
    expect(isEmptyNote({ title: '', body: '', items: [it1('  '), it1('Milk')] })).toBe(false);
  });
  it('previews a checklist as its open items', () => {
    const n = note('c', { kind: 'checklist', title: 'T', items: [it1('Milk'), it1('Old', true), it1('Eggs')] });
    expect(previewLine(n)).toBe('Milk, Eggs');
  });
  it('counts progress over non-blank items', () => {
    expect(checklistProgress([it1('a', true), it1(''), it1('b')])).toEqual({ done: 1, total: 2 });
  });
});
