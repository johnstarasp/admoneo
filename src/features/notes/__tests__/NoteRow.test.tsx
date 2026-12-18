import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef, type ComponentProps } from 'react';
import type { SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';

import { NoteRow } from '../components/NoteRow';

jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => jest.requireActual('@test/support/swipeable-mock'));
// The default text size: the actions show their labels.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: 1 }),
}));

const props = (over: Partial<ComponentProps<typeof NoteRow>> = {}): ComponentProps<typeof NoteRow> => ({
  testID: 'note-row-n1',
  selecting: false,
  selected: false,
  title: 'Milk',
  preview: '',
  color: null,
  icon: null,
  progress: null,
  hasUpcomingReminder: false,
  pinned: false,
  archived: false,
  a11yLabel: 'Milk',
  accessibilityActions: [],
  onAccessibilityAction: jest.fn(),
  onPress: jest.fn(),
  onPressIn: jest.fn(),
  onLongPress: jest.fn(),
  actionsOpen: false,
  pinOpen: false,
  swipeActionsShown: false,
  swipeRef: createRef<SwipeableMethods>(),
  onPin: jest.fn(),
  onArchive: jest.fn(),
  onDelete: jest.fn(),
  onSwipeStart: jest.fn(),
  onSwipeOpen: jest.fn(),
  onSwipeClose: jest.fn(),
  onSwipeWillOpen: jest.fn(),
  ...over,
});

const renderRow = (over: Partial<ComponentProps<typeof NoteRow>> = {}) =>
  render(
    <ThemeProvider preference="light">
      <NoteRow {...props(over)} />
    </ThemeProvider>,
  );

describe('NoteRow', () => {
  beforeAll(() => initI18n('en'));

  it('a long press on the row body asks for its actions; a tap opens it', async () => {
    const onLongPress = jest.fn();
    const onPress = jest.fn();
    await renderRow({ onLongPress, onPress });
    await fireEvent(screen.getByLabelText('Milk'), 'longPress');
    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Milk'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('before any swipe draws no swipe actions: only empty room of their width behind the row', async () => {
    await renderRow();
    const hidden = { includeHiddenElements: true };
    expect(screen.queryByText(en.notes.pin, hidden)).toBeNull();
    expect(screen.queryByText(en.notes.archive, hidden)).toBeNull();
    expect(screen.queryByText(en.actions.delete, hidden)).toBeNull();
    expect(screen.getByTestId('note-swipe-pin-room', hidden)).toBeTruthy();
    expect(screen.getByTestId('note-swipe-actions-room', hidden)).toBeTruthy();
  });

  it('once a swipe starts draws Pin behind the left edge and Archive / Delete behind the right', async () => {
    await renderRow({ swipeActionsShown: true });
    const hidden = { includeHiddenElements: true };
    expect(screen.getByText(en.notes.pin, hidden)).toBeTruthy();
    expect(screen.getByText(en.notes.archive, hidden)).toBeTruthy();
    expect(screen.getByText(en.actions.delete, hidden)).toBeTruthy();
  });

  it('the revealed Pin is a button: a tap on it pins, the swipe alone does not', async () => {
    const onPin = jest.fn();
    await renderRow({ swipeActionsShown: true, pinOpen: true, onPin });
    await fireEvent.press(screen.getByRole('button', { name: en.notes.pin }));
    expect(onPin).toHaveBeenCalledTimes(1);
  });

  it('a pinned note reveals Unpin', async () => {
    await renderRow({ swipeActionsShown: true, pinOpen: true, pinned: true });
    expect(screen.getByRole('button', { name: en.notes.unpin })).toBeTruthy();
  });

  it('keeps Pin hidden from assistive tech while its side is closed', async () => {
    await renderRow({ swipeActionsShown: true, pinOpen: false });
    expect(screen.queryByRole('button', { name: en.notes.pin })).toBeNull();
  });

  it('an archived note has no swipe right at all', async () => {
    await renderRow({ archived: true });
    expect(screen.queryByTestId('swipe-left-actions', { includeHiddenElements: true })).toBeNull();
  });
});
