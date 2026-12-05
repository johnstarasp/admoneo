import { sheetDetentsFor } from '@/navigation/sheet-detents';

describe('Add / Edit sheet detents', () => {
  it('iOS opens at 3/4 with a pull to full height at the default text size', () => {
    expect(sheetDetentsFor('ios', false)).toEqual([0.75, 1]);
  });

  it('iOS opens at full height when the text is large', () => {
    expect(sheetDetentsFor('ios', true)).toEqual([1]);
  });

  it.each([false, true])('Android always opens at full height (large text: %s), so Save is in view', (isLarge) => {
    expect(sheetDetentsFor('android', isLarge)).toEqual([1]);
  });
});
