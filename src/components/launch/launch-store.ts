import { useSyncExternalStore } from 'react';

/** Window rect of the Home header brand mark, where the launch logo lands. */
export type MarkRect = { x: number; y: number; width: number; height: number };

export const NO_RECT: MarkRect = { x: 0, y: 0, width: 0, height: 0 };

let markRect: MarkRect = NO_RECT;
let markRevealed = false;
let remeasure: (() => void) | null = null;
const rectListeners = new Set<(rect: MarkRect) => void>();
const revealListeners = new Set<() => void>();

export function setHeaderMarkRect(rect: MarkRect) {
  markRect = rect;
  rectListeners.forEach((l) => l(rect));
}
export function getHeaderMarkRect(): MarkRect {
  return markRect;
}
/** The launch animation mirrors the rect into a shared value it reads on the UI thread. */
export function subscribeHeaderMarkRect(listener: (rect: MarkRect) => void) {
  rectListeners.add(listener);
  return () => {
    rectListeners.delete(listener);
  };
}

/** The header mark registers how to re-read its window position (layout can settle after onLayout). */
export function registerHeaderMarkMeasure(fn: (() => void) | null) {
  remeasure = fn;
}
export function remeasureHeaderMark() {
  remeasure?.();
}

/** The header mark stays hidden until the flying launch logo has landed on it. */
export function revealHeaderMark() {
  if (markRevealed) return;
  markRevealed = true;
  revealListeners.forEach((l) => l());
}

const subscribeReveal = (l: () => void) => {
  revealListeners.add(l);
  return () => {
    revealListeners.delete(l);
  };
};
export function useHeaderMarkRevealed(): boolean {
  return useSyncExternalStore(subscribeReveal, () => markRevealed);
}

/** Tests only. */
export function resetLaunchStore() {
  markRect = NO_RECT;
  markRevealed = false;
  remeasure = null;
  revealListeners.forEach((l) => l());
}
