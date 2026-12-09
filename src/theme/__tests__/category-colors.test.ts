import { getColors, type Scheme } from '../colors';
import { CATEGORY_COLORS, categoryColor } from '../category-colors';
import { contrastRatio } from '../contrast';

const TOKENS = [
  'grey', 'red', 'orange', 'yellow', 'green', 'teal',
  'blue', 'indigo', 'purple', 'pink', 'brown', 'slate',
] as const;

describe('category colours', () => {
  it('defines all 12 tokens', () => {
    expect(Object.keys(CATEGORY_COLORS).sort()).toEqual([...TOKENS].sort());
  });

  for (const scheme of ['light', 'dark'] as Scheme[]) {
    for (const platform of ['ios', 'android'] as const) {
      it(`every token reaches 4.5:1 on the card (${scheme}/${platform})`, () => {
        const card = getColors(scheme, { platform, highContrast: false }).card;
        for (const token of TOKENS) {
          expect(contrastRatio(categoryColor(token, scheme), card)).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  }
});
