// Global Jest setup. Add shared mocks here.
jest.mock('expo-sqlite/kv-store', () => {
  const store = new Map<string, string>();
  const Storage = {
    getItemSync: (k: string) => store.get(k) ?? null,
    setItemSync: (k: string, v: string) => void store.set(k, v),
    removeItemSync: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  };
  return { __esModule: true, default: Storage, Storage };
});

// Reanimated/worklets have no native runtime in Jest; use their official mocks.
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
// Reanimated 4.7's native initializer registers a CSS event handler that its JS (Jest) module rejects.
jest.mock('react-native-reanimated/src/initializers', () => ({ initializeReanimatedModule: () => undefined }));

// Keyboard Controller is native-only; use the library's official Jest mock.
jest.mock('react-native-keyboard-controller', () => require('react-native-keyboard-controller/jest'));

// React Native Firebase needs native modules; tests talk to these stand-ins (modular API only).
jest.mock('@react-native-firebase/app', () => ({ getApp: jest.fn(() => ({ name: '[DEFAULT]' })) }));
jest.mock('@react-native-firebase/crashlytics', () => {
  const instance = { isCrashlyticsCollectionEnabled: false };
  return {
    getCrashlytics: jest.fn(() => instance),
    recordError: jest.fn(),
    setAttribute: jest.fn(() => Promise.resolve(null)),
    setCrashlyticsCollectionEnabled: jest.fn(() => Promise.resolve(null)),
    deleteUnsentReports: jest.fn(() => Promise.resolve()),
    log: jest.fn(),
    crash: jest.fn(),
  };
});
jest.mock('@react-native-firebase/analytics', () => {
  const instance = {};
  return {
    getAnalytics: jest.fn(() => instance),
    setAnalyticsCollectionEnabled: jest.fn(() => Promise.resolve()),
    logEvent: jest.fn(() => Promise.resolve()),
    logScreenView: jest.fn(() => Promise.resolve()),
  };
});

// Privacy guard across every test: any analytics call whose event, params or screen name falls outside
// the allowlist in test/support/analytics-guard.ts (enums/numbers only, never user text) fails the test.
// Calls are recorded by a pass-through spy installed per test, so a test's own restoreAllMocks keeps them.
let analyticsViolations: string[] = [];
beforeEach(() => {
  analyticsViolations = [];
  const guard = jest.requireActual<typeof import('./test/support/analytics-guard')>('./test/support/analytics-guard');
  const { analytics } = require('@/services/analytics') as typeof import('@/services/analytics');
  const event = analytics.event;
  const screen = analytics.screen;
  // A spy left from an earlier test in this file keeps its calls unless cleared: loggedEvents() is per test.
  if (jest.isMockFunction(event)) event.mockClear();
  if (jest.isMockFunction(screen)) screen.mockClear();
  if (!jest.isMockFunction(event)) {
    jest.spyOn(analytics, 'event').mockImplementation((...args: Parameters<typeof event>) => {
      analyticsViolations.push(...guard.findForbiddenParams(args[0], args[1]));
      event(...args);
    });
  }
  if (!jest.isMockFunction(screen)) {
    jest.spyOn(analytics, 'screen').mockImplementation((name) => {
      analyticsViolations.push(...guard.findForbiddenScreen(name));
      screen(name);
    });
  }
});
afterEach(() => {
  const found = analyticsViolations;
  analyticsViolations = [];
  if (found.length > 0) throw new Error(`Analytics params outside the allowlist: ${found.join(', ')}`);
});
