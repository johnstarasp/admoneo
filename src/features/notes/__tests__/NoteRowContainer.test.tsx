import { render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { makeCategory, makeNote } from '@test/support/fixtures';

import { NoteRowContainer, type NoteRowContainerProps } from '../components/NoteRowContainer';

const mockRowRenders = jest.fn();
jest.mock('../components/NoteRow', () => ({
  NoteRow: (props: { title: string }) => {
    mockRowRenders(props.title);
    return null;
  },
}));

const wrap = (node: ReactNode) => <ThemeProvider preference="light">{node}</ThemeProvider>;
const onOpen = jest.fn();
const onLongPress = jest.fn();
const onMoveStep = jest.fn();

const props = (over: Partial<NoteRowContainerProps> = {}): NoteRowContainerProps => ({
  // New but equal objects each time, as every live-query reload hands over.
  note: makeNote({ id: 'n1', title: 'Milk', categoryId: 'c1', updatedAt: 5 }),
  category: makeCategory({ id: 'c1', name: 'Shop', color: 'green', icon: 'cart' }),
  onOpen,
  onLongPress,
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
    ['dragging was turned off', { onMoveStep: undefined }],
  ])('re-renders when %s', async (_why, over) => {
    const r = await render(wrap(<NoteRowContainer {...props()} />));
    await r.rerender(wrap(<NoteRowContainer {...props(over)} />));
    expect(mockRowRenders).toHaveBeenCalledTimes(2);
  });
});
