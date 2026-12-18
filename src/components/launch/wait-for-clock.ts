/** Shortest re-check while the animation clock catches up (about a frame). */
const MIN_RECHECK_MS = 16;

/**
 * Runs `fn` after `delayMs`, but never before the UI-thread animation clock (`read`) has reached `mark`: a cold
 * start can drop frames, and the header mark must not appear (nor the overlay go) before the tile has landed.
 */
export const waitForClock = (
  read: () => number,
  mark: number,
  delayMs: number,
  fn: () => void,
  schedule: (ms: number, f: () => void) => void,
): void => {
  const check = () => {
    const behind = mark - read();
    if (behind <= 0) fn();
    else schedule(Math.max(MIN_RECHECK_MS, behind), check);
  };
  schedule(delayMs, check);
};
