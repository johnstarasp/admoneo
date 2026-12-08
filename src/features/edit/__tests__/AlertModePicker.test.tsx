import { fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';

import { initI18n } from '@/i18n';
import el from '@/i18n/locales/el.json';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';

import { AlertModePickerContainer as AlertModePicker } from '../components/AlertModePickerContainer';

const ui = (
  <ThemeProvider preference="light">
    <AlertModePicker options={['alarm', 'notification', 'both']} value="notification" onChange={jest.fn()} />
  </ThemeProvider>
);

describe('AlertModePicker', () => {
  it.each([
    ['en', en, [en.home.alertKind.alarm, en.home.alertKind.notification, en.edit.alertBoth]],
    ['el', el, [el.home.alertKind.alarm, el.home.alertKind.notification, el.edit.alertBoth]],
  ] as const)('keeps every %s segment label on one line, shrinking the font rather than wrapping', async (lang, _l, labels) => {
    initI18n(lang);
    await render(ui);
    for (const label of labels) {
      const text = screen.getByText(label);
      expect(text.props.numberOfLines).toBe(1);
      expect(text.props.adjustsFontSizeToFit).toBe(true);
      expect(text.props.minimumFontScale).toBeGreaterThanOrEqual(0.75);
    }
  });

  it('stays one row when the segments fit, and stacks rather than truncating when they do not', async () => {
    initI18n('en');
    await render(ui);
    const track = screen.getByTestId('alert-mode-picker');
    const direction = () => StyleSheet.flatten(screen.getByTestId('alert-mode-picker').props.style).flexDirection;
    expect(direction()).toBe('row');
    // The threshold scales with Dynamic Type: 3 segments × 96pt × fontScale (311pt = SE Settings card at 1×).
    const { fontScale } = Dimensions.get('window');
    const layout = (width: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height: 40 } } });
    await fireEvent(track, 'layout', layout(311 * fontScale));
    expect(direction()).toBe('row');
    await fireEvent(track, 'layout', layout(260 * fontScale));
    expect(direction()).toBe('column');
  });
});
