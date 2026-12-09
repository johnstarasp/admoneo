import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';

import { CategoryRow } from '../components/CategoryRow';
import { categoryIconSpec } from '../constants';

jest.mock('expo-symbols', () => {
  const { View } = jest.requireActual('react-native');
  return { SymbolView: (props: { name: { ios: string } }) => <View testID={`symbol-${props.name.ios}`} /> };
});

const metrics = { frame: { x: 0, y: 0, width: 375, height: 667 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

const renderRow = () =>
  render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider preference="light">
        <CategoryRow label="Work" color="orange" icon={categoryIconSpec('person')} onPress={jest.fn()} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );

describe('CategoryRow', () => {
  beforeAll(() => initI18n('en'));

  it('shows no colour dot', async () => {
    await renderRow();
    expect(screen.getByText('Work')).toBeTruthy();
    expect(screen.queryByTestId('note-category-dot')).toBeNull();
  });
});
