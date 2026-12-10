import { makeNote } from '@test/support/fixtures';

import { flattenNotes, notesKeyOf, sectionMoveOf } from '../notes-list';

const p1 = makeNote({ id: 'p1', pinned: true });
const p2 = makeNote({ id: 'p2', pinned: true });
const a = makeNote({ id: 'a' });
const b = makeNote({ id: 'b' });
const c = makeNote({ id: 'c' });

describe('flattenNotes', () => {
  it('lists the rest alone, without headers, when nothing is pinned', () => {
    const items = flattenNotes([], [a, b]);
    expect(items.map(notesKeyOf)).toEqual(['a', 'b']);
    expect(items[1]).toEqual({ type: 'note', note: b, section: 'rest', index: 1, isLast: true });
  });

  it('puts Pinned first, each section under its header, and numbers notes within their section', () => {
    const items = flattenNotes([p1, p2], [a]);
    expect(items.map(notesKeyOf)).toEqual(['header-pinned', 'p1', 'p2', 'header-others', 'a']);
    expect(items[2]).toEqual({ type: 'note', note: p2, section: 'pinned', index: 1, isLast: true });
    expect(items[4]).toEqual({ type: 'note', note: a, section: 'rest', index: 0, isLast: true });
  });

  it('leaves out the Notes header when everything is pinned', () => {
    expect(flattenNotes([p1], []).map(notesKeyOf)).toEqual(['header-pinned', 'p1']);
  });
});

describe('sectionMoveOf', () => {
  // header-pinned, p1, p2, header-others, a, b, c
  const items = flattenNotes([p1, p2], [a, b, c]);

  it('turns flat indexes into a move within the section', () => {
    expect(sectionMoveOf(items, 6, 4)).toEqual({ section: 'rest', from: 2, to: 0 });
    expect(sectionMoveOf(items, 1, 2)).toEqual({ section: 'pinned', from: 0, to: 1 });
  });

  it('keeps a note in its own section: a drop past the edge lands on the edge', () => {
    expect(sectionMoveOf(items, 6, 0)).toEqual({ section: 'rest', from: 2, to: 0 });
    expect(sectionMoveOf(items, 5, 3)).toEqual({ section: 'rest', from: 1, to: 0 });
    expect(sectionMoveOf(items, 1, 6)).toEqual({ section: 'pinned', from: 0, to: 1 });
  });

  it('moves nothing for the same place, a drop that clamps back onto it, or a header', () => {
    expect(sectionMoveOf(items, 4, 4)).toBeNull();
    expect(sectionMoveOf(items, 4, 2)).toBeNull();
    expect(sectionMoveOf(items, 2, 5)).toBeNull();
    expect(sectionMoveOf(items, 0, 3)).toBeNull();
    expect(sectionMoveOf(items, 9, 0)).toBeNull();
  });

  it('works on a list without headers', () => {
    expect(sectionMoveOf(flattenNotes([], [a, b, c]), 0, 2)).toEqual({ section: 'rest', from: 0, to: 2 });
  });
});
