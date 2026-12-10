import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';

import { SortSheet } from '../components/SortSheet';

jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SymbolView: (props: { name: { ios: string } }) => <View testID={`symbol-${props.name.ios}`} /> };
});

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

type Props = ComponentProps<typeof SortSheet>;
const baseProps = (over: Partial<Props> = {}): Props => ({
  visible: true,
  sort: 'newest',
  onSelect: jest.fn(),
  onClose: jest.fn(),
  ...over,
});
const renderSheet = (props: Props) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <SortSheet {...props} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );

describe('SortSheet', () => {
  beforeAll(() => initI18n('en'));

  it('titled Sort, lists My order, Newest first, Oldest first and Cancel', async () => {
    await renderSheet(baseProps());
    expect(screen.getByTestId('sort-sheet')).toBeTruthy();
    expect(screen.getByText(en.notes.sortTitle)).toBeTruthy();
    for (const key of ['manual', 'newest', 'oldest', 'cancel']) expect(screen.getByTestId(`sort-sheet-${key}`)).toBeTruthy();
    for (const name of [en.notes.sortManual, en.notes.sortNewest, en.notes.sortOldest, en.actions.cancel]) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
  });

  it('checks the current sort only', async () => {
    await renderSheet(baseProps());
    expect(screen.getByRole('button', { name: en.notes.sortNewest })).toBeSelected();
    expect(screen.getByRole('button', { name: en.notes.sortManual })).not.toBeSelected();
    expect(screen.getAllByTestId('symbol-checkmark', { includeHiddenElements: true })).toHaveLength(1);
  });

  it('a row hands back its sort; Cancel closes', async () => {
    const props = baseProps();
    await renderSheet(props);
    await fireEvent.press(screen.getByTestId('sort-sheet-oldest'));
    expect(props.onSelect).toHaveBeenCalledWith('oldest');
    await fireEvent.press(screen.getByTestId('sort-sheet-cancel'));
    expect(props.onClose).toHaveBeenCalled();
  });
});
