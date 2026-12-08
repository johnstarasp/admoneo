import { fireEvent, render, screen } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import el from '@/i18n/locales/el.json';
import en from '@/i18n/locales/en.json';
import { ThemeProvider } from '@/theme';

import { NAME_LINES } from '../components/constants';
import { NameCardContainer as NameCard } from '../components/NameCardContainer';

jest.mock('@/features/shared/haptics', () => ({ haptics: { light: jest.fn() } }));

const renderCard = () =>
  render(
    <ThemeProvider preference="light">
      <NameCard />
    </ThemeProvider>,
  );

describe('NameCard', () => {
  beforeAll(() => initI18n('en'));

  it('shows the dictionary entry and the first line', async () => {
    await renderCard();
    expect(screen.getByText('admoneō')).toBeTruthy();
    expect(screen.getByText(en.settings.name.senses)).toBeTruthy();
    expect(screen.getByText(`“${en.settings.name.line1}”`)).toBeTruthy();
  });

  it('each tap shows the next line and wraps back to the first', async () => {
    await renderCard();
    const card = screen.getByRole('button');
    await fireEvent.press(card);
    expect(screen.getByText(`“${en.settings.name.line2}”`)).toBeTruthy();
    for (let i = 2; i < NAME_LINES; i++) await fireEvent.press(card);
    expect(screen.getByText(`“${en.settings.name.line5}”`)).toBeTruthy();
    await fireEvent.press(card);
    expect(screen.getByText(`“${en.settings.name.line1}”`)).toBeTruthy();
  });

  it('every locale has exactly NAME_LINES lines', () => {
    for (const names of [en.settings.name, el.settings.name]) {
      const lines = Object.keys(names).filter((k) => /^line\d+$/.test(k));
      expect(lines).toHaveLength(NAME_LINES);
    }
  });
});
