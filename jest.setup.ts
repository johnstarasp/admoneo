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

// Sentry's package pulls ESM-only @sentry/core; tests never talk to Sentry.
// Minimal mock: extend it whenever app code starts using another Sentry API.
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  captureException: jest.fn(),
  wrap: <T>(component: T) => component,
}));
