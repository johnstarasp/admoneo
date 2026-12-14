/**
 * The reminder Siri just added, for Home's short "Saved" banner. A tiny store: the Siri handler sets it, the banner's
 * container reads it and clears it once shown.
 */
export type SiriSaved = { title: string; at: number; key: number };

let current: SiriSaved | null = null;
let nextKey = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const showSiriSaved = (saved: { title: string; at: number }) => {
  current = { ...saved, key: nextKey++ };
  emit();
};

export const clearSiriSaved = () => {
  if (current === null) return;
  current = null;
  emit();
};

export const getSiriSaved = (): SiriSaved | null => current;

export const subscribeSiriSaved = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
