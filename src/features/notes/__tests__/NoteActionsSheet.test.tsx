import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';

import { NoteActionsSheet } from '../components/NoteActionsSheet';
import { NOTE_TITLE_LINES, NOTE_TITLE_LINES_LARGE } from '../constants';

jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SymbolView: (props: { name: { ios: string } }) => <View testID={`symbol-${props.name.ios}`} /> };
});

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

type Props = ComponentProps<typeof NoteActionsSheet>;
const baseProps = (over: Partial<Props> = {}): Props => ({
  visible: true,
  title: 'Grocery list',
  categoryName: 'Groceries',
  categoryIcon: { ios: 'cart.fill', android: 'shopping_cart' },
  categoryColor: 'green',
  progress: { done: 3, total: 7 },
  actions: [
    { key: 'pin', label: en.notes.pin, icon: 'pin' },
    { key: 'makeReminder', label: en.notes.makeReminder, icon: 'alarm' },
    { key: 'archive', label: en.notes.archive, icon: 'archive' },
    { key: 'delete', label: en.actions.delete, icon: 'trash', destructive: true },
  ],
  onSelect: jest.fn(),
  onClose: jest.fn(),
  onDismiss: jest.fn(),
  ...over,
});
const renderSheet = (props: Props) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <NoteActionsSheet {...props} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );

describe('NoteActionsSheet', () => {
  beforeAll(() => initI18n('en'));
  afterEach(() => {
    mockFontScale = 1;
  });

  it("shows the note's title, its category with icon and checklist progress, the actions and Cancel", async () => {
    await renderSheet(baseProps());
    expect(screen.getByTestId('note-actions-sheet')).toBeTruthy();
    expect(screen.getByText('Grocery list').props.numberOfLines).toBe(NOTE_TITLE_LINES);
    expect(screen.getByText('Groceries · 3/7')).toBeTruthy();
    expect(screen.getByLabelText(`Groceries, ${en.notes.progressA11y.replace('{{done}}', '3').replace('{{total}}', '7')}`)).toBeTruthy();
    expect(screen.getByTestId('symbol-cart.fill', { includeHiddenElements: true })).toBeTruthy();
    for (const name of [en.notes.pin, en.notes.makeReminder, en.notes.archive, en.actions.delete, en.actions.cancel]) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
  });

  it('a note without a category or items: the muted line names no category, with no progress', async () => {
    await renderSheet(baseProps({ categoryName: en.notes.noCategory, categoryIcon: null, categoryColor: null, progress: null }));
    expect(screen.getByText(en.notes.noCategory)).toBeTruthy();
    expect(screen.queryByTestId('symbol-cart.fill', { includeHiddenElements: true })).toBeNull();
  });

  it('a long title takes one more line at large text', async () => {
    mockFontScale = 2;
    await renderSheet(baseProps());
    expect(screen.getByText('Grocery list').props.numberOfLines).toBe(NOTE_TITLE_LINES_LARGE);
  });

  it('hands back the picked action; Cancel closes', async () => {
    const props = baseProps();
    await renderSheet(props);
    await fireEvent.press(screen.getByTestId('note-actions-sheet-delete'));
    expect(props.onSelect).toHaveBeenCalledWith('delete');
    await fireEvent.press(screen.getByTestId('note-actions-sheet-cancel'));
    expect(props.onClose).toHaveBeenCalled();
  });
});
