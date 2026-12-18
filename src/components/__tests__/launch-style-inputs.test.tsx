import { renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { ThemeProvider } from '@/theme';

import { FEATHER_STEPS } from '../launch/constants';
import { useLaunchAnimation } from '../launch/use-launch-animation';

type Updater = (() => unknown) & { __closure?: Record<string, unknown> };
const mockUpdaters: Updater[] = [];

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual<Record<string, unknown>>('react-native-reanimated/mock');
  const shared = <T,>(value: T) => {
    const sv = { value, _isReanimatedSharedValue: true, get: () => sv.value, set: (v: T) => (sv.value = v) };
    return sv;
  };
  const record = (updater: Updater) => {
    mockUpdaters.push(updater);
    return {};
  };
  return {
    ...actual,
    useSharedValue: shared,
    useDerivedValue: (fn: () => unknown) => shared(fn()),
    useAnimatedStyle: record,
    useAnimatedProps: record,
    useReducedMotion: () => false,
  };
});

/**
 * What Reanimated does to decide when an animated style re-runs (mappers.ts extractInputs): it subscribes to the
 * shared values in the updater's closure, looking into arrays and plain objects but never into functions. A shared
 * value reached only through a helper worklet is not seen, so the style is drawn once and then only on a re-render.
 */
const inputsOf = (value: unknown, found: unknown[] = []): unknown[] => {
  if (Array.isArray(value)) value.forEach((v) => v && inputsOf(v, found));
  else if ((value as { _isReanimatedSharedValue?: boolean })?._isReanimatedSharedValue) found.push(value);
  else if (value && Object.getPrototypeOf(value) === Object.prototype) Object.values(value).forEach((v) => v && inputsOf(v, found));
  return found;
};

const wrapper = ({ children }: { children: ReactNode }) => <ThemeProvider preference="light">{children}</ThemeProvider>;

describe('useLaunchAnimation animated styles', () => {
  it('lets Reanimated see a shared value in every animated style and prop, so each one moves on every frame', async () => {
    await renderHook(() => useLaunchAnimation({ play: true, onFinish: jest.fn() }), { wrapper });
    expect(mockUpdaters.length).toBeGreaterThan(0);
    mockUpdaters.forEach((u) => expect(u.__closure).toBeDefined());
    const blind = mockUpdaters.filter((u) => inputsOf(Object.values(u.__closure ?? {})).length === 0);
    expect(blind.map((u) => Object.keys(u.__closure ?? {}).join(','))).toEqual([]);
  });

  // Each ring of Home's soft edge is a see-through shape redrawn over the whole screen on every frame of the reveal;
  // four of them dropped the glide's last 0.3 s to about 30 fps (10 slow frames), two cost about 3.
  it('draws the soft edge with at most two rings, one animated path each', async () => {
    const { result } = await renderHook(() => useLaunchAnimation({ play: true, onFinish: jest.fn() }), { wrapper });
    expect(FEATHER_STEPS).toBeLessThanOrEqual(2);
    expect(result.current.featherProps).toHaveLength(FEATHER_STEPS);
  });
});
