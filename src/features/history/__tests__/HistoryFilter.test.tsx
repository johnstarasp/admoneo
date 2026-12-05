import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { initI18n } from '@/i18n';
import { ThemeProvider } from '@/theme';

import { HistoryFilter } from '../components/HistoryFilter';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));

const renderFilter = () =>
  render(
    <ThemeProvider preference="light">
      <HistoryFilter value="all" onChange={jest.fn()} />
    </ThemeProvider>,
  );
const segment = (label: string) => StyleSheet.flatten(screen.getByLabelText(label).props.style);

describe('HistoryFilter', () => {
  beforeAll(() => initI18n('en'));
  afterEach(() => {
    mockFontScale = 1;
  });

  it('at the default size gives the three segments equal widths', async () => {
    await renderFilter();
    expect(segment('Missed')).toMatchObject({ flex: 1 });
    expect(segment('Missed').flexBasis).toBeUndefined();
    // A long label (Ολοκληρωμένα on a 360 dp phone) shrinks a little to fit instead of "Ολοκληρωμέ…".
    expect(screen.getByText('Missed').props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
  });

  it('at 2× sizes each segment by its label, and labels shrink to fit instead of truncating', async () => {
    mockFontScale = 2;
    await renderFilter();
    expect(segment('Missed')).toMatchObject({ flex: 0, flexGrow: 1, flexShrink: 1, flexBasis: 'auto' });
    const label = screen.getByText('Missed');
    expect(label.props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
  });
});
