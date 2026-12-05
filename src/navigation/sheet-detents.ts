/** Add / Edit sheet heights as fractions of the screen. */
const SHEET_DETENTS = [0.75, 1];
const SHEET_DETENTS_FULL = [1];

/**
 * iOS opens the sheet at 3/4 with a pull to full height. Android always opens at full height: at 3/4 its
 * sheet put Save / Add below the fold until the keyboard pushed it up. Large text is full height everywhere,
 * since 3/4 leaves too little room for the form.
 */
export function sheetDetentsFor(os: string, isLarge: boolean): number[] {
  return os === 'android' || isLarge ? SHEET_DETENTS_FULL : SHEET_DETENTS;
}
