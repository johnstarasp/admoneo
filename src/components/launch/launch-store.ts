import { useSyncExternalStore } from 'react';
import { makeMutable } from 'react-native-reanimated';

/** Window rect of the Home header brand mark (variant B), where the launch logo lands. */
export type MarkRect = { x: number; y: number; width: number; height: number };

/** Read on the UI thread while the tile flies; width 0 = not measured yet. */
export const headerMarkTarget = makeMutable<MarkRect>({ x: 0, y: 0, width: 0, height: 0 });

let markRevealed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export function setHeaderMarkRect(rect: MarkRect) {
  headerMarkTarget.value = rect;
}

/** The header mark stays hidden until the flying launch logo has landed on it. */
export function revealHeaderMark() {
  if (markRevealed) return;
  markRevealed = true;
  emit();
}

export function useHeaderMarkRevealed(): boolean {
  return useSyncExternalStore(subscribe, () => markRevealed);
}

/** Tests only. */
export function resetLaunchStore() {
  headerMarkTarget.value = { x: 0, y: 0, width: 0, height: 0 };
  markRevealed = false;
  emit();
}
