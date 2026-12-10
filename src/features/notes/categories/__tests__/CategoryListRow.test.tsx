import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { Gesture, GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';
import { categoryColor } from '@/theme/category-colors';

import { categoryIconSpec } from '../../constants';
import { NAME_MAX_FONT_SCALE } from '../constants';
import { CategoryListRow } from '../CategoryListRow';

jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SymbolView: (props: { name: { ios: string }; tintColor: string }) => (
      <View testID={`symbol-${props.name.ios}`} tintColor={props.tintColor} />
    ),
  };
});

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));

const metrics = { frame: { x: 0, y: 0, width: 375, height: 667 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const renderRow = () =>
  render(
    <GestureHandlerRootView>
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <CategoryListRow
          testID="row"
          name="Προσωπικά"
          color="blue"
          icon={categoryIconSpec('person')}
          accessibilityActions={[]}
          onAccessibilityAction={jest.fn()}
          onPress={jest.fn()}
          dragHold={Gesture.LongPress()}
        />
      </ThemeProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>,
  );

const layoutOf = () => StyleSheet.flatten(screen.getByTestId('category-row-main').props.style);

describe('CategoryListRow', () => {
  beforeAll(() => initI18n('el'));
  afterEach(() => {
    mockFontScale = 1;
  });

  it('shows no colour dot', async () => {
    await renderRow();
    expect(screen.queryByTestId('category-dot')).toBeNull();
  });

  it('tints the icon with the category colour', async () => {
    await renderRow();
    const icon = screen.getByTestId(`symbol-${categoryIconSpec('person').ios}`);
    expect(icon.props.tintColor).toBe(categoryColor('blue', 'light'));
  });

  it('stops the name growing at accessibility sizes, so a long Greek word wraps between words, not mid-word', async () => {
    await renderRow();
    expect(screen.getByText('Προσωπικά').props.maxFontSizeMultiplier).toBe(NAME_MAX_FONT_SCALE);
    expect(NAME_MAX_FONT_SCALE).toBeLessThanOrEqual(1.5);
  });

  it.each([1, 2])('puts the icon and the name on one row, centred, at font scale %d', async (scale) => {
    mockFontScale = scale;
    await renderRow();
    const layout = layoutOf();
    expect(layout.flexDirection).toBe('row');
    expect(layout.alignItems).toBe('center');
    expect(screen.getByText('Προσωπικά')).toBeTruthy();
  });
});
