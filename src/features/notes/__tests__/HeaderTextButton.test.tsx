import { render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';

import { HeaderTextButton } from '../components/HeaderTextButton';
import { HEADER_TEXT_MAX_FONT_SCALE } from '../constants';

describe('HeaderTextButton', () => {
  it('stops growing early, so Cancel, More and Save all fit in the header at the biggest text size in Greek', async () => {
    await render(
      <ThemeProvider preference="light">
        <HeaderTextButton label="Αποθήκευση" onPress={jest.fn()} emphasis />
      </ThemeProvider>,
    );
    expect(screen.getByText('Αποθήκευση').props.maxFontSizeMultiplier).toBe(HEADER_TEXT_MAX_FONT_SCALE);
    expect(HEADER_TEXT_MAX_FONT_SCALE).toBeLessThanOrEqual(1.3);
  });
});
