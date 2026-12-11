import { render, screen } from '@testing-library/react-native';
import type { ReactTestRendererJSON } from 'react-test-renderer';

import { getColors, illustrationColors, ThemeProvider } from '@/theme';
import { illustration } from '@/theme/palette';

import { ILLUSTRATION_MAX, ILLUSTRATION_SIZE_TIGHT, SHORT_SCREEN_HEIGHT } from '../constants';
import { EmptyIllustration } from '../EmptyIllustration';
import { illustrationSize } from '../illustration-size';
import { ILLUSTRATIONS } from '../registry';
import type { IllustrationKind } from '../types';

let mockFontScale = 1;
let mockHeight = 844;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: mockHeight, scale: 3, fontScale: mockFontScale }),
}));

const KINDS = Object.keys(ILLUSTRATIONS) as IllustrationKind[];

type Json = ReactTestRendererJSON | ReactTestRendererJSON[] | null;
/** The drawing's root Svg (the one with the 160 box) in the rendered tree. */
const findSvg = (node: Json): ReactTestRendererJSON | null => {
  if (!node) return null;
  if (Array.isArray(node)) return node.map(findSvg).find(Boolean) ?? null;
  if (node.props.vbWidth === 160) return node;
  return findSvg((node.children ?? []).filter((c): c is ReactTestRendererJSON => typeof c !== 'string'));
};
const svgWidth = () => findSvg(screen.toJSON() as Json)?.props.width;

describe('illustrations', () => {
  afterEach(() => {
    mockFontScale = 1;
    mockHeight = 844;
  });

  it('covers every empty state: all clear, no results, notes, archive, history and categories', () => {
    expect(KINDS.sort()).toEqual(['allClear', 'noArchived', 'noCategories', 'noHistory', 'noNotes', 'noResults']);
  });

  it.each(KINDS.flatMap((kind) => [[kind, 'light'] as const, [kind, 'dark'] as const]))(
    '%s draws at the size it is given in %s',
    async (kind, scheme) => {
      const Illustration = ILLUSTRATIONS[kind];
      await render(<Illustration colors={illustrationColors(scheme)} size={120} />);
      const svg = findSvg(screen.toJSON() as Json);
      expect(svg?.props.width).toBe(120);
      expect(svg?.props.height).toBe(120);
    },
  );

  it('every illustration is memoised and named', () => {
    for (const kind of KINDS) {
      const Illustration = ILLUSTRATIONS[kind] as unknown as { $$typeof: symbol; displayName?: string };
      expect(Illustration.$$typeof).toBe(Symbol.for('react.memo'));
      expect(Illustration.displayName).toMatch(/Illustration$/);
    }
  });
});

describe('illustrationColors', () => {
  it('resolves every role for each scheme, and the same object every time (stable memo props)', () => {
    const light = illustrationColors('light');
    const dark = illustrationColors('dark');
    for (const role of Object.keys(illustration) as (keyof typeof illustration)[]) {
      expect(light[role]).toBe(illustration[role].light);
      expect(dark[role]).toBe(illustration[role].dark);
    }
    expect(illustrationColors('light')).toBe(light);
  });

  it('has no backdrop: the cut-out gaps are the screen background, and the paper stands apart from it', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const c = illustrationColors(scheme);
      expect(c.cutout).toBe(getColors(scheme, { platform: 'ios', highContrast: false }).background);
      expect(c.paper).not.toBe(c.cutout);
      expect(c.paperEdge).not.toBe(c.paper);
    }
  });
});

describe('illustrationSize', () => {
  it('is big at default and enlarged text: about 60% of the width, capped', () => {
    expect(illustrationSize(1, 402, 874)).toBe(249);
    expect(illustrationSize(1.3, 375, 667)).toBe(233);
    expect(illustrationSize(1, 1024, 1366)).toBe(ILLUSTRATION_MAX);
  });

  it('shrinks at large text, and more on a short screen', () => {
    expect(illustrationSize(1.5, 402, 874)).toBe(181);
    expect(illustrationSize(2, 375, SHORT_SCREEN_HEIGHT - 33)).toBe(ILLUSTRATION_SIZE_TIGHT);
  });
});

describe('EmptyIllustration', () => {
  const themed = (node: React.ReactNode) => <ThemeProvider preference="dark">{node}</ThemeProvider>;

  it('is decorative: hidden from assistive tech, keeps its test id, sized for the default text', async () => {
    await render(themed(<EmptyIllustration kind="noResults" />));
    const frame = screen.getByTestId('empty-illustration', { includeHiddenElements: true });
    expect(frame.props.accessibilityElementsHidden).toBe(true);
    expect(frame.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(svgWidth()).toBe(242);
  });

  it('draws smaller at large text on a small phone', async () => {
    mockFontScale = 2;
    mockHeight = 667;
    await render(themed(<EmptyIllustration kind="allClear" />));
    expect(svgWidth()).toBe(ILLUSTRATION_SIZE_TIGHT);
  });
});
