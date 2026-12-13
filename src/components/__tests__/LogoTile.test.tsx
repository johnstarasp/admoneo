import { render, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { brand, ThemeProvider } from '@/theme';

import { EYES_CLOSED } from '../launch/geometry';
import { LogoTile } from '../launch/LogoTile';
import { useLaunchAnimation } from '../launch/use-launch-animation';

let mockReduceMotion = false;
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated/mock'),
  useReducedMotion: () => mockReduceMotion,
}));

/** react-native-svg stores a colour as an opaque ARGB integer. */
const fill = (hex: string) => `"payload":${0xff000000 + parseInt(hex.slice(1), 16)}`;

const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider preference="light">{children}</ThemeProvider>;

describe('LogoTile', () => {
  it('draws the cream tile with the ink cat, and the deep purple tile with the darker cat when dark', async () => {
    const light = JSON.stringify((await render(<LogoTile size={28} idPrefix="a" />)).toJSON());
    expect(light).toContain(fill(brand.cream));
    expect(light).toContain(fill(brand.ink));
    expect(light).not.toContain(fill(brand.darkTile));

    const dark = JSON.stringify((await render(<LogoTile size={28} dark idPrefix="b" />)).toJSON());
    expect(dark).toContain(fill(brand.darkTile));
    expect(dark).toContain(fill(brand.darkInk));
    expect(dark).toContain(fill(brand.darkCard));
  });
});

describe('useLaunchAnimation (the cat)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockReduceMotion = false;
  });
  afterEach(() => jest.useRealTimers());

  it('starts as the splash: the cat asleep (head low, eyes closed), the box empty', async () => {
    const { result } = await renderHook(() => useLaunchAnimation({ play: false, onFinish: jest.fn() }), { wrapper });
    expect(result.current.rise.value).toBe(0);
    expect(result.current.blink.value).toBe(EYES_CLOSED);
    expect(result.current.check.value).toBe(0);
  });

  it('with Reduce Motion, shows the cat awake with the ticked box at once', async () => {
    mockReduceMotion = true;
    const { result } = await renderHook(() => useLaunchAnimation({ play: true, onFinish: jest.fn() }), { wrapper });
    expect(result.current.rise.value).toBe(1);
    expect(result.current.blink.value).toBe(1);
    expect(result.current.check.value).toBe(1);
  });
});
