import { render, screen } from '@testing-library/react-native';

import { initI18n, setLanguage } from '@/i18n';
import { ThemeProvider } from '@/theme';

import { Text } from '../Text';
import { uppercase } from '../text-case';

describe('Text', () => {
  const wrap = (node: React.ReactNode) => <ThemeProvider preference="light">{node}</ThemeProvider>;

  it('caps growth by variant: a large title stops at 1.4×', async () => {
    await render(wrap(<Text variant="largeTitle">Today</Text>));
    expect(screen.getByText('Today').props.maxFontSizeMultiplier).toBe(1.4);
  });

  it('lets body text grow to 2×', async () => {
    await render(wrap(<Text>Pick up package</Text>));
    expect(screen.getByText('Pick up package').props.maxFontSizeMultiplier).toBe(2);
  });

  it("uses the caller's cap when one is given", async () => {
    await render(
      wrap(
        <Text variant="largeTitle" maxFontSizeMultiplier={1.2}>
          Today
        </Text>,
      ),
    );
    expect(screen.getByText('Today').props.maxFontSizeMultiplier).toBe(1.2);
  });

  describe('overline uppercase', () => {
    beforeAll(() => initI18n('en'));
    afterEach(() => setLanguage('en'));

    it('uppercases Greek without tonos', () => {
      expect(uppercase('Επόμενο · Ξυπνητήρι', 'el')).toBe('ΕΠΟΜΕΝΟ · ΞΥΠΝΗΤΗΡΙ');
      expect(uppercase('λογαριασμός', 'el')).toBe('ΛΟΓΑΡΙΑΣΜΟΣ');
    });

    it('keeps the dialytika', () => {
      expect(uppercase('ϊ', 'el')).toBe('Ϊ');
      expect(uppercase('ΐ', 'el')).toBe('Ϊ');
      expect(uppercase('ΰ', 'el')).toBe('Ϋ');
      expect(uppercase('ίδρυση ΐ', 'el')).toBe('ΙΔΡΥΣΗ Ϊ');
    });

    it('uppercases English normally', () => {
      expect(uppercase('Next up', 'en')).toBe('NEXT UP');
    });

    it('transforms string children in the current language, keeps the original for screen readers', async () => {
      setLanguage('el');
      await render(wrap(<Text variant="overline">Επόμενο · Ξυπνητήρι</Text>));
      const node = screen.getByText('ΕΠΟΜΕΝΟ · ΞΥΠΝΗΤΗΡΙ');
      expect(node.props.accessibilityLabel).toBe('Επόμενο · Ξυπνητήρι');
    });

    it('leaves other variants and non-string children alone', async () => {
      await render(
        wrap(
          <>
            <Text>Next up</Text>
            <Text variant="overline">
              <Text>inner</Text>
            </Text>
          </>,
        ),
      );
      expect(screen.getByText('Next up')).toBeTruthy();
      expect(screen.getByText('inner')).toBeTruthy();
    });
  });
});
