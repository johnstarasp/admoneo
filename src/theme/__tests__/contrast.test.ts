import { getColors, type Scheme } from '../colors';
import { contrastRatio } from '../contrast';

describe('contrastRatio', () => {
  it('black on white is 21', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
  });
  it('is symmetric', () => {
    expect(contrastRatio('#FF9500', '#000000')).toBeCloseTo(contrastRatio('#000000', '#FF9500'), 5);
  });
});

describe('palette contrast (>= 4.5:1)', () => {
  const schemes: Scheme[] = ['light', 'dark'];
  for (const scheme of schemes) {
    for (const platform of ['ios', 'android'] as const) {
      for (const highContrast of [false, true]) {
        it(`${scheme}/${platform}/hc=${highContrast}`, () => {
          const c = getColors(scheme, { platform, highContrast });
          for (const fg of ['text', 'textMuted', 'overdue'] as const) {
            for (const bg of ['background', 'card'] as const) {
              expect(contrastRatio(c[fg], c[bg])).toBeGreaterThanOrEqual(4.5);
            }
          }
          expect(contrastRatio(c.onTint, c.tint)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(c.onHero, c.heroBackground)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(c.onHeroMuted, c.heroBackground)).toBeGreaterThanOrEqual(4.5);
          // Hero buttons and swipe actions.
          expect(contrastRatio(c.onHero, c.heroAction)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(c.heroBackground, c.onHero)).toBeGreaterThanOrEqual(4.5);
          for (const bg of ['done', 'alarm'] as const) {
            expect(contrastRatio(c.onTint, c[bg])).toBeGreaterThanOrEqual(4.5);
          }
        });
      }
    }
  }
});
