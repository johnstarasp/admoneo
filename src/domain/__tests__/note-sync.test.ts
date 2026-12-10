import { makeCategory, makeNote } from '@test/support/fixtures';

import {
  fromCategoryDoc,
  fromNoteDoc,
  mergeCategory,
  mergeNote,
  sameCategory,
  sameNote,
  toCategoryDoc,
  toNoteDoc,
} from '@/domain/note-sync';
import { NOTE_SYNC_LIMITS } from '@/domain/notes-constants';
import { SYNC_DOC_VERSION } from '@/domain/sync-docs';

describe('note docs', () => {
  const checklist = makeNote({
    kind: 'checklist',
    title: 'Shop',
    items: [
      { id: 'i1', text: 'Milk', done: false },
      { id: 'i2', text: 'Eggs', done: true },
    ],
    categoryId: 'c1',
    pinned: true,
    pinnedPosition: 2.5,
    position: 0.25,
    createdAt: 1,
    updatedAt: 5,
    positionUpdatedAt: 6,
    pinUpdatedAt: 7,
  });

  it('round-trips a live note (the search key is rebuilt, never sent)', () => {
    const doc = toNoteDoc(checklist);
    expect(doc).not.toHaveProperty('searchText');
    expect(doc.v).toBe(SYNC_DOC_VERSION);
    expect(fromNoteDoc(checklist.id, doc)).toEqual(checklist);
  });

  it('pushes a tombstone without its text', () => {
    const doc = toNoteDoc({ ...checklist, deletedAt: 9, updatedAt: 9 });
    expect(doc).toMatchObject({ title: '', body: '', items: [], categoryId: null, deletedAt: 9, updatedAt: 9 });
  });

  const doc = toNoteDoc(checklist);
  it.each([
    ['future version', { ...doc, v: SYNC_DOC_VERSION + 1 }],
    ['unknown kind', { ...doc, kind: 'drawing' }],
    ['title too long', { ...doc, title: 'x'.repeat(NOTE_SYNC_LIMITS.title + 1) }],
    ['body too long', { ...doc, body: 'x'.repeat(NOTE_SYNC_LIMITS.body + 1) }],
    ['items not a list', { ...doc, items: '[]' }],
    ['too many items', { ...doc, items: Array.from({ length: 501 }, (_, i) => ({ id: `i${i}`, text: '', done: false })) }],
    ['malformed item', { ...doc, items: [{ id: 'i1', text: 'Milk' }] }],
    ['item text too long', { ...doc, items: [{ id: 'i1', text: 'x'.repeat(501), done: false }] }],
    ['duplicate item ids', { ...doc, items: [{ id: 'i1', text: 'a', done: false }, { id: 'i1', text: 'b', done: false }] }],
    ['non-numeric position', { ...doc, position: '1' }],
    ['non-finite clock', { ...doc, pinUpdatedAt: Infinity }],
    ['pinned not a boolean', { ...doc, pinned: 1 }],
    ['bad category id', { ...doc, categoryId: 3 }],
    ['not an object', 'note'],
  ])('rejects %s', (_label, d) => {
    expect(fromNoteDoc('n1', d)).toBeNull();
  });
});

describe('category docs', () => {
  const c = makeCategory({ name: 'Trips', color: 'teal', icon: 'plane', position: 3, updatedAt: 4, positionUpdatedAt: 5 });

  it('round-trips, a default included', () => {
    expect(fromCategoryDoc(c.id, toCategoryDoc(c))).toEqual(c);
    const d = makeCategory({ id: 'default-work', name: null, defaultKey: 'work', updatedAt: 0, positionUpdatedAt: 0 });
    expect(fromCategoryDoc(d.id, toCategoryDoc(d))).toEqual(d);
  });

  it('pushes a tombstone without its name', () => {
    expect(toCategoryDoc({ ...c, deletedAt: 8 })).toMatchObject({ name: null, deletedAt: 8 });
  });

  const doc = toCategoryDoc(c);
  it.each([
    ['unknown colour', { ...doc, color: 'gold' }],
    ['unknown default key', { ...doc, defaultKey: 'pets' }],
    ['name too long', { ...doc, name: 'x'.repeat(NOTE_SYNC_LIMITS.categoryName + 1) }],
    ['icon not a string', { ...doc, icon: 1 }],
    ['missing order clock', { ...doc, positionUpdatedAt: undefined }],
  ])('rejects %s', (_label, d) => {
    expect(fromCategoryDoc('c1', d)).toBeNull();
  });
});

describe('mergeNote', () => {
  const base = makeNote({ title: 'Base', body: 'b', position: 1, pinned: false, updatedAt: 10, positionUpdatedAt: 10, pinUpdatedAt: 10 });

  it('takes the remote note when there is no local one', () => {
    expect(mergeNote(null, base)).toBe(base);
  });

  it('keeps an edit made on one device and a reorder made on the other, whatever their order in time', () => {
    const edited = { ...base, title: 'Edited', updatedAt: 20 };
    const moved = { ...base, position: 7, positionUpdatedAt: 30 };
    const a = mergeNote(edited, moved);
    const b = mergeNote(moved, edited);
    expect(a).toMatchObject({ title: 'Edited', position: 7, updatedAt: 20, positionUpdatedAt: 30 });
    expect(sameNote(a, b)).toBe(true);
  });

  it('a renumber (every row moved, later) never overwrites an earlier text edit', () => {
    const edited = { ...base, body: 'typed', updatedAt: 20 };
    const renumbered = { ...base, position: 3, positionUpdatedAt: 50 };
    expect(mergeNote(edited, renumbered)).toMatchObject({ body: 'typed', position: 3 });
  });

  it('keeps pinned and its pinned position together, by the pin clock', () => {
    const pinned = { ...base, pinned: true, pinnedPosition: 4, pinUpdatedAt: 20 };
    const moved = { ...base, position: 9, positionUpdatedAt: 30 };
    expect(mergeNote(moved, pinned)).toMatchObject({ pinned: true, pinnedPosition: 4, position: 9 });
  });

  it('lets a deletion win over a later edit, on both sides', () => {
    const deleted = { ...base, deletedAt: 15, updatedAt: 15, title: '' };
    const edited = { ...base, title: 'Later', updatedAt: 99 };
    expect(mergeNote(edited, deleted).deletedAt).toBe(15);
    expect(mergeNote(deleted, edited).deletedAt).toBe(15);
  });

  it('breaks a clock tie the same way on both devices', () => {
    const x = { ...base, title: 'X', updatedAt: 20 };
    const y = { ...base, title: 'Y', updatedAt: 20 };
    expect(mergeNote(x, y).title).toBe(mergeNote(y, x).title);
  });

  it('returns the local object itself when nothing changes, so callers can skip the write', () => {
    expect(mergeNote(base, { ...base })).toBe(base);
  });
});

describe('mergeCategory', () => {
  const base = makeCategory({ name: 'A', position: 1, updatedAt: 10, positionUpdatedAt: 10 });

  it('merges name and position by their own clocks', () => {
    const renamed = { ...base, name: 'B', updatedAt: 20 };
    const moved = { ...base, position: 5, positionUpdatedAt: 30 };
    expect(mergeCategory(renamed, moved)).toMatchObject({ name: 'B', position: 5 });
    expect(sameCategory(mergeCategory(renamed, moved), mergeCategory(moved, renamed))).toBe(true);
  });

  it('a fresh install\'s pristine default (clocks 0) loses to the backed-up rename', () => {
    const pristine = makeCategory({ id: 'default-work', name: null, defaultKey: 'work', updatedAt: 0, positionUpdatedAt: 0, position: 4 });
    const renamed = { ...pristine, name: 'Job', updatedAt: 500, position: 1, positionUpdatedAt: 400 };
    expect(mergeCategory(pristine, renamed)).toMatchObject({ name: 'Job', position: 1 });
  });

  it('lets a deletion win', () => {
    const deleted = { ...base, deletedAt: 12, updatedAt: 12 };
    expect(mergeCategory(deleted, { ...base, name: 'Z', updatedAt: 90 }).deletedAt).toBe(12);
    expect(mergeCategory({ ...base, name: 'Z', updatedAt: 90 }, deleted).deletedAt).toBe(12);
  });
});
