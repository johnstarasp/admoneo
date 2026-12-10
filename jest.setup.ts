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
// Tests run as on a physical phone; diagnostics tests switch this off to check simulators never collect.
jest.mock('@/services/real-device', () => ({ isRealDevice: jest.fn(() => true) }));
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

jest.mock('@react-native-firebase/auth', () => {
  const instance = { currentUser: null };
  return {
    getAuth: jest.fn(() => instance),
    onAuthStateChanged: jest.fn(() => () => undefined),
    signInWithCredential: jest.fn(() => Promise.resolve({ user: null })),
    signOut: jest.fn(() => Promise.resolve()),
    deleteUser: jest.fn(() => Promise.resolve()),
    reauthenticateWithCredential: jest.fn(() => Promise.resolve({ user: null })),
    revokeToken: jest.fn(() => Promise.resolve()),
    GoogleAuthProvider: { credential: jest.fn(() => ({ providerId: 'google.com' })) },
    AppleAuthProvider: { credential: jest.fn(() => ({ providerId: 'apple.com' })) },
  };
});
// Native sign-in modules: each test scripts the responses through these jest.fn()s.
jest.mock('expo-apple-authentication', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    isAvailableAsync: jest.fn(() => Promise.resolve(true)),
    signInAsync: jest.fn(() => Promise.reject(Object.assign(new Error('canceled'), { code: 'ERR_REQUEST_CANCELED' }))),
    AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
    AppleAuthenticationButtonType: { SIGN_IN: 0, CONTINUE: 1, SIGN_UP: 2 },
    AppleAuthenticationButtonStyle: { WHITE: 0, WHITE_OUTLINE: 1, BLACK: 2 },
    // The system button stands in as a plain pressable carrying its props.
    AppleAuthenticationButton: (props: Record<string, unknown>) => React.createElement(Pressable, props),
  };
});
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(() => Promise.resolve(true)),
    signIn: jest.fn(() => Promise.resolve({ type: 'cancelled', data: null })),
    signOut: jest.fn(() => Promise.resolve(null)),
  },
  isCancelledResponse: (r: { type: string }) => r.type === 'cancelled',
  isSuccessResponse: (r: { type: string }) => r.type === 'success',
}));
// Firestore stand-in: refs are plain `{ path }` objects, queries record their constraints, and each test
// scripts `getDocs` / inspects `writeBatch` through the exported jest.fn()s (modular API only).
jest.mock('@react-native-firebase/firestore', () => {
  const SERVER_TIMESTAMP = { __sentinel: 'serverTimestamp' };
  class Timestamp {
    ms: number;
    constructor(millis: number) {
      this.ms = millis;
    }
    static fromMillis(millis: number) {
      return new Timestamp(millis);
    }
    toMillis() {
      return this.ms;
    }
  }
  const db = { __db: true };
  return {
    Timestamp,
    getFirestore: jest.fn(() => db),
    initializeFirestore: jest.fn(() => db),
    collection: jest.fn((_db: unknown, ...path: string[]) => ({ path: path.join('/') })),
    doc: jest.fn((parent: { path?: string }, ...path: string[]) => ({
      path: [parent.path, ...path].filter(Boolean).join('/'),
    })),
    query: jest.fn((source: unknown, ...constraints: unknown[]) => ({ source, constraints })),
    where: jest.fn((field: string, op: string, value: unknown) => ({ type: 'where', field, op, value })),
    orderBy: jest.fn((field: string) => ({ type: 'orderBy', field })),
    limit: jest.fn((n: number) => ({ type: 'limit', n })),
    startAfter: jest.fn((snap: unknown) => ({ type: 'startAfter', snap })),
    getDocs: jest.fn(() => Promise.resolve({ docs: [], empty: true, size: 0 })),
    serverTimestamp: jest.fn(() => SERVER_TIMESTAMP),
    writeBatch: jest.fn(() => ({
      set: jest.fn(),
      delete: jest.fn(),
      commit: jest.fn(() => Promise.resolve()),
    })),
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

// The app's prompts queue at module level (showAlert): each test starts with none showing.
afterEach(() => {
  const { resetPrompts } = require('@/features/shared/prompts') as typeof import('@/features/shared/prompts');
  resetPrompts();
});

// Widgets and Live Activities (expo-widgets) are native-only: tests get the no-op bridge; widget tests inject fakes.
jest.mock('@/services/widgets/native-bridge', () => jest.requireActual('@/services/widgets/native-bridge.ts'));
