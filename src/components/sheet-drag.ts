import { SHEET_CLOSE_FRACTION, SHEET_FLING_VELOCITY } from './constants';

/**
 * On release of a drag down on a bottom sheet: close it (pulled past its share of the sheet, or flung down fast) or
 * snap it back. `offset` is how far it is pulled down, `height` its measured height (0 before the first layout).
 */
export const shouldCloseSheet = (offset: number, velocityY: number, height: number): boolean => {
  'worklet';
  if (offset <= 0 || velocityY < -SHEET_FLING_VELOCITY) return false;
  if (velocityY > SHEET_FLING_VELOCITY) return true;
  return height > 0 && offset > height * SHEET_CLOSE_FRACTION;
};
