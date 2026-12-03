import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { analytics } from '../analytics';
import { useScreenTracking } from '../screen-tracking';

let mockPath = '/';
jest.mock('expo-router', () => ({ usePathname: () => mockPath }));

let appStateListener: ((s: AppStateStatus) => void) | null = null;
const remove = jest.fn();

beforeEach(() => {
  mockPath = '/';
  appStateListener = null;
  remove.mockClear();
  (analytics.screen as jest.Mock).mockClear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, l) => {
    appStateListener = l as (s: AppStateStatus) => void;
    return { remove };
  });
});

const screens = () => (analytics.screen as jest.Mock).mock.calls.map((c: unknown[]) => c[0]);

describe('useScreenTracking', () => {
  it('logs the first screen once on mount', async () => {
    await renderHook(() => useScreenTracking());
    expect(screens()).toEqual(['home']);
  });

  it('logs once per pathname change, with the route template instead of ids', async () => {
    const { rerender } = await renderHook(() => useScreenTracking());
    mockPath = '/reminder/r-123';
    await rerender({});
    await rerender({}); // same path again: no second log
    mockPath = '/reminder/r-123/edit';
    await rerender({});
    mockPath = '/reminder/r-123';
    await rerender({}); // back to detail after the sheet closes: a new focus
    expect(screens()).toEqual(['home', 'reminder_detail', 'reminder_edit', 'reminder_detail']);
    expect(JSON.stringify((analytics.screen as jest.Mock).mock.calls)).not.toContain('r-123');
  });

  it('logs the current screen again when the app returns from the background, once', async () => {
    mockPath = '/history';
    await renderHook(() => useScreenTracking());
    await act(async () => {
      appStateListener?.('inactive'); // e.g. control center: not a new focus
      appStateListener?.('active');
    });
    expect(screens()).toEqual(['history']);
    await act(async () => {
      appStateListener?.('background');
      appStateListener?.('active');
      appStateListener?.('active');
    });
    expect(screens()).toEqual(['history', 'history']);
  });

  it('skips unknown routes and removes its AppState listener on unmount', async () => {
    mockPath = '/unknown/route/here';
    const { unmount } = await renderHook(() => useScreenTracking());
    expect(screens()).toEqual([]);
    await unmount();
    expect(remove).toHaveBeenCalled();
  });
});
