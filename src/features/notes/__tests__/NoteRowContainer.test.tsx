import { act, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';

import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { makeCategory, makeNote } from '@test/support/fixtures';

import { NoteRowContainer, type NoteRowContainerProps } from '../components/NoteRowContainer';

type RowProps = {
  title: string;
  menuOpen: boolean;
  menuActions: { key: string; onPress: () => void }[];
  onLongPress?: () => void;
  onMenuDismiss: () => void;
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
const noteActions = { onTogglePin: jest.fn(), onMakeReminder: jest.fn(), onToggleArchive: jest.fn(), onDelete: jest.fn() };
const swipeGroup = { willOpen: jest.fn(), closed: jest.fn(), closeOpen: jest.fn() };
const onMoveStep = jest.fn();

const props = (over: Partial<NoteRowContainerProps> = {}): NoteRowContainerProps => ({
  // New but equal objects each time, as every live-query reload hands over.
  note: makeNote({ id: 'n1', title: 'Milk', categoryId: 'c1', updatedAt: 5 }),
  category: makeCategory({ id: 'c1', name: 'Shop', color: 'green', icon: 'cart' }),
  onOpen,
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

describe('NoteRowContainer context menu', () => {
  beforeAll(() => initI18n('en'));

  it('iOS: the native menu opens itself on a long press, so the row has no long press of its own', async () => {
    await render(wrap(<NoteRowContainer {...props()} />));
    expect(mockLastRow?.onLongPress).toBeUndefined();
    expect(mockLastRow?.menuOpen).toBe(false);
  });

  it('Android: a long press opens the menu, and a dismiss closes it', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    try {
      await render(wrap(<NoteRowContainer {...props()} />));
      await act(async () => mockLastRow?.onLongPress?.());
      expect(mockLastRow?.menuOpen).toBe(true);
      await act(async () => mockLastRow?.onMenuDismiss());
      expect(mockLastRow?.menuOpen).toBe(false);
      await act(async () => mockLastRow?.onLongPress?.());
      await act(async () => mockLastRow?.menuActions.find((a) => a.key === 'archive')?.onPress());
      expect(noteActions.onToggleArchive).toHaveBeenCalledWith(expect.objectContaining({ id: 'n1' }));
      expect(mockLastRow?.menuOpen).toBe(false);
    } finally {
      jest.restoreAllMocks();
    }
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
