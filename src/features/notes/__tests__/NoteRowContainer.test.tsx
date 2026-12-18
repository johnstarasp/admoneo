import { act, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { makeCategory, makeNote } from '@test/support/fixtures';

import { NoteRowContainer, type NoteRowContainerProps } from '../components/NoteRowContainer';

type RowProps = {
  title: string;
  onLongPress: () => void;
  onAccessibilityAction: (e: { nativeEvent: { actionName: string } }) => void;
  swipeActionsShown: boolean;
  onSwipeStart: () => void;
};
const mockRowRenders = jest.fn();
let mockLastRow: RowProps | undefined;
jest.mock('../components/NoteRow', () => ({
  NoteRow: (props: RowProps) => {
    mockRowRenders(props.title);
    mockLastRow = props;
    return null;
  },
}));

const wrap = (node: ReactNode) => <ThemeProvider preference="light">{node}</ThemeProvider>;
const onOpen = jest.fn();
const noteActions = { onTogglePin: jest.fn(), onMakeReminder: jest.fn(), onToggleArchive: jest.fn(), onDelete: jest.fn(), onSelect: jest.fn() };
const swipeGroup = { willOpen: jest.fn(), closed: jest.fn(), closeOpen: jest.fn() };
const onMoveStep = jest.fn();
const onShowActions = jest.fn();

const props = (over: Partial<NoteRowContainerProps> = {}): NoteRowContainerProps => ({
  // New but equal objects each time, as every live-query reload hands over.
  note: makeNote({ id: 'n1', title: 'Milk', categoryId: 'c1', updatedAt: 5 }),
  category: makeCategory({ id: 'c1', name: 'Shop', color: 'green', icon: 'cart' }),
  onOpen,
  onShowActions,
  noteActions,
  swipeGroup,
  hasUpcomingReminder: false,
  section: 'rest',
  isFirst: true,
  isLast: false,
  onMoveStep,
  ...over,
});

describe('NoteRowContainer memo', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => mockRowRenders.mockClear());

  it('does not re-render for a reload with equal but new note and category objects', async () => {
    const r = await render(wrap(<NoteRowContainer {...props()} />));
    expect(mockRowRenders).toHaveBeenCalledTimes(1);
    await r.rerender(wrap(<NoteRowContainer {...props()} />));
    expect(mockRowRenders).toHaveBeenCalledTimes(1);
  });

  it.each<[string, Partial<NoteRowContainerProps>]>([
    ['the note changed', { note: makeNote({ id: 'n1', title: 'Oat milk', categoryId: 'c1', updatedAt: 6 }) }],
    ['the category look changed', { category: makeCategory({ id: 'c1', name: 'Shop', color: 'red', icon: 'cart' }) }],
    ['its reminder mark changed', { hasUpcomingReminder: true }],
    ['its place changed', { isLast: true }],
    ['it was pinned', { note: makeNote({ id: 'n1', title: 'Milk', categoryId: 'c1', updatedAt: 5, pinned: true }) }],
    ['it was archived', { note: makeNote({ id: 'n1', title: 'Milk', categoryId: 'c1', updatedAt: 5, archived: true }) }],
    ['dragging was turned off', { onMoveStep: undefined }],
  ])('re-renders when %s', async (_why, over) => {
    const r = await render(wrap(<NoteRowContainer {...props()} />));
    await r.rerender(wrap(<NoteRowContainer {...props(over)} />));
    expect(mockRowRenders).toHaveBeenCalledTimes(2);
  });
});

describe('NoteRowContainer actions sheet', () => {
  beforeAll(() => initI18n('en'));

  it("a long press on the row asks the screen for this note's actions sheet, on iOS and Android alike", async () => {
    await render(wrap(<NoteRowContainer {...props()} />));
    await act(async () => mockLastRow?.onLongPress());
    expect(onShowActions).toHaveBeenCalledWith(expect.objectContaining({ id: 'n1' }));
  });

  it('keeps the note actions as accessibility actions, run at once', async () => {
    await render(wrap(<NoteRowContainer {...props()} />));
    await act(async () => mockLastRow?.onAccessibilityAction({ nativeEvent: { actionName: 'archive' } }));
    expect(noteActions.onToggleArchive).toHaveBeenCalledWith(expect.objectContaining({ id: 'n1' }));
  });
});

describe('NoteRowContainer swipe actions', () => {
  beforeAll(() => initI18n('en'));

  it('draws the swipe actions only once a swipe starts, and not for the next note a recycled row shows', async () => {
    const r = await render(wrap(<NoteRowContainer {...props()} />));
    expect(mockLastRow?.swipeActionsShown).toBe(false);
    await act(async () => mockLastRow?.onSwipeStart());
    expect(mockLastRow?.swipeActionsShown).toBe(true);
    await r.rerender(wrap(<NoteRowContainer {...props({ note: makeNote({ id: 'n2', title: 'Eggs' }) })} />));
    expect(mockLastRow?.swipeActionsShown).toBe(false);
  });
});
