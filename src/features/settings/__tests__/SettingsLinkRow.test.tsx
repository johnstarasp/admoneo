import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ThemeProvider } from '@/theme';

import { SettingsLinkRow } from '../components/SettingsLinkRow';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));

const renderRow = () =>
  render(
    <ThemeProvider preference="light">
      <SettingsLinkRow label="Alarms" value="Off — Open Settings" onPress={jest.fn()} action />
    </ThemeProvider>,
  );
const rowStyle = () => StyleSheet.flatten(screen.getByLabelText('Alarms, Off — Open Settings').props.style);

describe('SettingsLinkRow', () => {
  afterEach(() => {
    mockFontScale = 1;
  });

  it('at the default size shows label and status side by side', async () => {
    await renderRow();
    expect(rowStyle().flexDirection).toBe('row');
    expect(StyleSheet.flatten(screen.getByText('Off — Open Settings').props.style).textAlign).toBe('right');
  });

  it('at 2× puts the status under the label', async () => {
    mockFontScale = 2;
    await renderRow();
    expect(rowStyle().flexDirection).toBe('column');
    expect(StyleSheet.flatten(screen.getByText('Off — Open Settings').props.style).textAlign).toBeUndefined();
  });
});
