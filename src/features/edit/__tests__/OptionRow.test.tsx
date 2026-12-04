import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ThemeProvider } from '@/theme';

import { OptionRow } from '../components/OptionRow';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));

const renderRow = () =>
  render(
    <ThemeProvider preference="light">
      <OptionRow icon="repeat" label="Repeat" value="Never" expanded={false} onToggle={jest.fn()}>
        {null}
      </OptionRow>
    </ThemeProvider>,
  );
const valueAlign = () => StyleSheet.flatten(screen.getByText('Never').props.style).textAlign;

describe('OptionRow', () => {
  afterEach(() => {
    mockFontScale = 1;
  });

  it('at the default size shows the value right-aligned beside the label', async () => {
    await renderRow();
    expect(valueAlign()).toBe('right');
  });

  it('at 2× puts the value under the label so neither breaks mid-word', async () => {
    mockFontScale = 2;
    await renderRow();
    expect(valueAlign()).toBeUndefined();
    expect(screen.getByLabelText('Repeat, Never')).toBeTruthy();
  });
});
