import { render } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import type { ComponentProps, ReactNode } from 'react';

import { ThemeProvider, useTheme, type ColorRole } from '@/theme';

import { Icon } from '../Icon';
import { ICONS } from '../icons';

type SymbolProps = ComponentProps<typeof import('expo-symbols').SymbolView>;

const mockSymbolView = jest.fn<null, [SymbolProps]>(() => null);
jest.mock('expo-symbols', () => ({ SymbolView: (props: SymbolProps) => mockSymbolView(props) }));

// The font module is platform-resolved (icon-font.android.ts on Android); a test can swap it in.
let mockIconFont: import('@/theme/icon-font').IconFont | null = null;
jest.mock('@/theme/icon-font', () => ({
  get iconFont() {
    return mockIconFont;
  },
}));

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));

const wrap = (children: ReactNode) => <ThemeProvider preference="light">{children}</ThemeProvider>;
/** The theme's colour for a role, read the way the app reads it. */
async function themeColor(role: ColorRole): Promise<string> {
  let value = '';
  function Probe() {
    value = useTheme().colors[role];
    return null;
  }
  await render(wrap(<Probe />));
  return value;
}

const lastProps = (): SymbolProps => mockSymbolView.mock.calls[mockSymbolView.mock.calls.length - 1][0];

describe('Icon', () => {
  beforeEach(() => mockSymbolView.mockClear());

  it('renders every name as an SF Symbol (iOS) and a Material Symbol (Android), tinted from the theme', async () => {
    const alarm = await themeColor('alarm');
    for (const name of Object.keys(ICONS) as (keyof typeof ICONS)[]) {
      await render(wrap(<Icon name={name} size={20} color="alarm" />));
      const props = lastProps();
      expect(props.name).toEqual({ ios: ICONS[name].ios, android: ICONS[name].android, web: ICONS[name].android });
      expect(props.size).toBe(20);
      expect(props.tintColor).toBe(alarm);
      expect(alarm).toBeTruthy();
    }
  });

  it('is hidden from assistive tech on both platforms', async () => {
    await render(wrap(<Icon name="bell" />));
    expect(lastProps()).toMatchObject({
      accessible: false,
      accessibilityElementsHidden: true,
      importantForAccessibility: 'no-hide-descendants',
      'aria-hidden': true,
    });
  });

  it('uses the Material Symbols Rounded font on Android, and none on iOS', async () => {
    await render(wrap(<Icon name="gear" />));
    expect(lastProps().weight).toBeUndefined();

    const android = jest.requireActual<typeof import('@/theme/icon-font')>('@/theme/icon-font.android');
    expect(android.iconFont?.name).toMatch(/^MaterialSymbolsRounded_/);
    mockIconFont = android.iconFont;
    try {
      await render(wrap(<Icon name="gear" />));
      expect(lastProps().weight).toEqual({ ios: 'unspecified', android: android.iconFont });
    } finally {
      mockIconFont = null;
    }
  });

  describe('with large text', () => {
    afterEach(() => {
      mockFontScale = 1;
    });

    it('keeps its size at the default text size', async () => {
      await render(wrap(<Icon name="bell" size={22} />));
      expect(lastProps().size).toBe(22);
    });

    it('grows with the text, up to twice its size', async () => {
      mockFontScale = 1.5;
      await render(wrap(<Icon name="bell" size={22} />));
      expect(lastProps().size).toBe(33);
      mockFontScale = 3;
      await render(wrap(<Icon name="bell" size={22} />));
      expect(lastProps().size).toBe(44);
    });

    it('on Android draws the glyph at the target size in a box of that size', async () => {
      // The Material Symbol is a font glyph that Android already scales by fontScale (sp): pass a size that
      // cancels it, and size the box explicitly, or the glyph outgrows its box and is clipped.
      jest.replaceProperty(Platform, 'OS', 'android');
      try {
        mockFontScale = 2;
        await render(wrap(<Icon name="bell" size={22} />));
        expect(lastProps().size).toBe(22);
        expect(lastProps().style).toEqual({ width: 44, height: 44 });
        await render(wrap(<Icon name="plus" size={28} fixedSize />));
        expect(lastProps().size).toBe(14);
        expect(lastProps().style).toEqual({ width: 28, height: 28 });
      } finally {
        jest.restoreAllMocks();
      }
    });

    it('keeps a fixed size when asked to', async () => {
      mockFontScale = 3;
      await render(wrap(<Icon name="plus" size={22} fixedSize />));
      expect(lastProps().size).toBe(22);
    });
  });

  it('only names real Material Symbols, never emoji or text glyphs', () => {
    const symbolsDir = join(dirname(require.resolve('expo-symbols/package.json')), 'build/android');
    const known = JSON.parse(readFileSync(join(symbolsDir, 'symbols.json'), 'utf8')) as Record<string, number>;
    for (const { android } of Object.values(ICONS)) {
      expect(android).toMatch(/^[a-z0-9_]+$/);
      expect(known).toHaveProperty([android]);
    }
    // The whole source stays ASCII: no emoji fallbacks sneak back in.
    const source = readFileSync(join(__dirname, '..', 'Icon.tsx'), 'utf8');
    expect(source).toMatch(/^[\x00-\x7F]*$/);
  });
});
