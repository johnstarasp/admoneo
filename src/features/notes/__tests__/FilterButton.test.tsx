import { fireEvent, render, screen } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';

import { FilterButton } from '../components/FilterButton';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));
jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SymbolView: (props: { name: { ios: string } }) => <View testID={`symbol-${props.name.ios}`} /> };
});

const renderButton = (onPress = jest.fn(), label = 'Groceries, Work') =>
  render(
    <ThemeProvider preference="light">
      <FilterButton label={label} onPress={onPress} />
    </ThemeProvider>,
  );

describe('FilterButton', () => {
  beforeAll(() => initI18n('en'));
  afterEach(() => {
    mockFontScale = 1;
  });

  it('shows the label and a chevron, and says what it filters', async () => {
    const onPress = jest.fn();
    await renderButton(onPress);
    expect(screen.getByText('Groceries, Work')).toBeTruthy();
    expect(screen.getByTestId('symbol-chevron.down')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Filter: Groceries, Work' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('keeps the label on one line, or two with large text', async () => {
    await renderButton();
    expect(screen.getByText('Groceries, Work').props.numberOfLines).toBe(1);
    mockFontScale = 2;
    await renderButton();
    expect(screen.getByText('Groceries, Work').props.numberOfLines).toBe(2);
  });
});
