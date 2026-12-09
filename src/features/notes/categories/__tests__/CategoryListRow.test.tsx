import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';

import { categoryIconSpec } from '../../constants';
import { CategoryListRow } from '../CategoryListRow';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));

const metrics = { frame: { x: 0, y: 0, width: 375, height: 667 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const renderRow = () =>
  render(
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
          onDragStart={jest.fn()}
        />
      </ThemeProvider>
    </SafeAreaProvider>,
  );

const layoutOf = () => StyleSheet.flatten(screen.getByTestId('category-row-main').props.style);

describe('CategoryListRow', () => {
  beforeAll(() => initI18n('el'));
  afterEach(() => {
    mockFontScale = 1;
  });

  it('shows the name beside the colour dot and icon at normal text size', async () => {
    await renderRow();
    expect(layoutOf().flexDirection).toBe('row');
  });

  it('gives the name its own full-width line at large text, so a long word is not split', async () => {
    mockFontScale = 2;
    await renderRow();
    expect(layoutOf().flexDirection).toBe('column');
    expect(StyleSheet.flatten(screen.getByText('Προσωπικά').props.style).alignSelf).toBe('stretch');
  });
});
