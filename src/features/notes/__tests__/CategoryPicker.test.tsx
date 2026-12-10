import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { initI18n } from '@/i18n';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';

import { CategoryPicker } from '../components/CategoryPicker';
import type { CategoryChoice } from '../components/CategoryOption';

jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SymbolView: () => <View /> };
});

const metrics = { frame: { x: 0, y: 0, width: 400, height: 900 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const choices: CategoryChoice[] = [
  { id: null, label: 'No category', color: null, icon: null, selected: true },
  { id: 'w', label: 'Work', color: 'orange', icon: null, selected: false },
];

const renderPicker = (onSelect = jest.fn(), onClose = jest.fn()) =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <CategoryPicker visible choices={choices} onSelect={onSelect} onClose={onClose} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );

describe('CategoryPicker', () => {
  beforeAll(() => initI18n('en'));

  it('is a bottom sheet that fits its rows, never taller than 75% of the screen', async () => {
    await renderPicker();
    const sheet = screen.getByTestId('category-picker');
    expect(sheet).toHaveStyle({ maxHeight: '75%' });
    expect(StyleSheet.flatten(sheet.props.style).flex).toBeUndefined();
    expect(screen.getByTestId('category-picker-list')).toHaveStyle({ flexGrow: 0, flexShrink: 1 });
  });

  it('picks a row, and Cancel or the dimmed area closes it', async () => {
    const onSelect = jest.fn();
    const onClose = jest.fn();
    await renderPicker(onSelect, onClose);
    await fireEvent.press(screen.getByText('Work'));
    expect(onSelect).toHaveBeenCalledWith('w');
    await fireEvent.press(screen.getByRole('button', { name: en.actions.cancel }));
    await fireEvent.press(screen.getByTestId('sheet-backdrop', { includeHiddenElements: true }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
