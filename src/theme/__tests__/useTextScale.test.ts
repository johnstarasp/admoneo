import { renderHook } from '@testing-library/react-native';

import { ICON_SCALE_CAP, scaledSize, TEXT_SCALE_CAPS, useTextScale } from '../useTextScale';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));

describe('TEXT_SCALE_CAPS', () => {
  it('caps display text early and lets reading text grow the most', () => {
    expect(TEXT_SCALE_CAPS).toEqual({
      largeTitle: 1.4,
      countdown: 1.4,
      title: 1.6,
      headline: 2.0,
      body: 2.0,
      callout: 2.0,
      caption: 1.6,
      overline: 1.6,
    });
  });

  it('lets icons grow up to twice their size', () => {
    expect(ICON_SCALE_CAP).toBe(2);
  });
});

describe('useTextScale', () => {
  const at = async (fontScale: number) => {
    mockFontScale = fontScale;
    const { result } = await renderHook(() => useTextScale());
    return result.current;
  };

  it.each([
    [1.0, false, false],
    [1.14, false, false],
    [1.15, true, false],
    [1.49, true, false],
    [1.5, true, true],
    [3.1, true, true],
  ])('at fontScale %d: isEnlarged %s, isLarge %s', async (fontScale, isEnlarged, isLarge) => {
    expect(await at(fontScale)).toEqual({ fontScale, isEnlarged, isLarge });
  });
});

describe('scaledSize', () => {
  it('grows with the text up to the cap and never shrinks below the base', () => {
    expect(scaledSize(22, 1, 2)).toBe(22);
    expect(scaledSize(22, 0.85, 2)).toBe(22);
    expect(scaledSize(22, 1.5, 2)).toBe(33);
    expect(scaledSize(22, 3, 2)).toBe(44);
    expect(scaledSize(44, 3.1, 1.6)).toBe(70);
  });
});
