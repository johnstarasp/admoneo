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
