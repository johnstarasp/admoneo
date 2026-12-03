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
