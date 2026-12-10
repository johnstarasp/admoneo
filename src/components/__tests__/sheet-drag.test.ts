import { SHEET_CLOSE_FRACTION, SHEET_FLING_VELOCITY } from '../constants';
import { shouldCloseSheet } from '../sheet-drag';

describe('shouldCloseSheet', () => {
  const height = 400;

  it('closes once dragged past its share of the sheet', () => {
    expect(shouldCloseSheet(height * SHEET_CLOSE_FRACTION + 1, 0, height)).toBe(true);
  });

  it('snaps back from a short, slow drag', () => {
    expect(shouldCloseSheet(height * SHEET_CLOSE_FRACTION - 1, 0, height)).toBe(false);
  });

  it('closes on a fast fling down, even a short one', () => {
    expect(shouldCloseSheet(20, SHEET_FLING_VELOCITY + 1, height)).toBe(true);
  });

  it('never closes on a fling up, or when not pulled down at all', () => {
    expect(shouldCloseSheet(height * SHEET_CLOSE_FRACTION + 1, -SHEET_FLING_VELOCITY * 2, height)).toBe(false);
    expect(shouldCloseSheet(0, SHEET_FLING_VELOCITY * 2, height)).toBe(false);
  });

  it('before the sheet is measured, only a fling closes it', () => {
    expect(shouldCloseSheet(50, 0, 0)).toBe(false);
    expect(shouldCloseSheet(50, SHEET_FLING_VELOCITY + 1, 0)).toBe(true);
  });
});
