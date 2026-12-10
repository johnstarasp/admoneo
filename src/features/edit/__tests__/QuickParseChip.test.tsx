import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ThemeProvider } from '@/theme';

import { QuickParseChip } from '../components/QuickParseChip';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 320, height: 568, scale: 2, fontScale: mockFontScale }),
}));

const props = {
  summary: 'Tomorrow · 18:00',
  a11yLabel: 'Understood: Tomorrow at 18:00. Double-tap to use.',
  segments: [
    { text: 'Call mom ', matched: false },
    { text: 'tomorrow at 6', matched: true },
  ],
  useLabel: 'Use',
  dismissLabel: 'Dismiss suggestion',
};

const renderChip = async (scheme: 'light' | 'dark' = 'light') => {
  const onUse = jest.fn();
  const onDismiss = jest.fn();
  await render(
    <ThemeProvider preference={scheme}>
      <QuickParseChip {...props} onUse={onUse} onDismiss={onDismiss} />
    </ThemeProvider>,
  );
  return { onUse, onDismiss };
};

describe('QuickParseChip', () => {
  afterEach(() => {
    mockFontScale = 1;
  });

  it('shows what was understood, the typed text and Use', async () => {
    await renderChip();
    expect(screen.getByText('Tomorrow · 18:00')).toBeTruthy();
    expect(screen.getByText('tomorrow at 6')).toBeTruthy();
    expect(screen.getByText('Use')).toBeTruthy();
  });

  it('marks the understood words', async () => {
    await renderChip();
    expect(StyleSheet.flatten(screen.getByText('tomorrow at 6').props.style).textDecorationLine).toBe('underline');
  });

  it('is one button for assistive tech, labelled with what tapping does', async () => {
    const { onUse } = await renderChip();
    const chip = screen.getByLabelText(props.a11yLabel);
    expect(chip.props.accessibilityRole).toBe('button');
    await fireEvent.press(chip);
    expect(onUse).toHaveBeenCalledTimes(1);
  });

  it('× dismisses without using', async () => {
    const { onUse, onDismiss } = await renderChip();
    await fireEvent.press(screen.getByLabelText('Dismiss suggestion'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onUse).not.toHaveBeenCalled();
  });

  it('keeps both targets at least 44 pt', async () => {
    await renderChip();
    for (const label of [props.a11yLabel, 'Dismiss suggestion']) {
      const style = StyleSheet.flatten(screen.getByLabelText(label).props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(44);
    }
    expect(StyleSheet.flatten(screen.getByTestId('quick-parse-chip').props.style).minHeight).toBeGreaterThanOrEqual(44);
  });

  it('wraps at large text instead of truncating', async () => {
    mockFontScale = 3;
    await renderChip('dark');
    const summary = screen.getByText('Tomorrow · 18:00');
    expect(summary.props.numberOfLines).toBeUndefined();
    const body = StyleSheet.flatten(screen.getByLabelText(props.a11yLabel).props.style);
    expect(body.flexWrap).toBe('wrap');
  });
});
