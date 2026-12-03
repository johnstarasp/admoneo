/** Same shape as expo-symbols' Android weight: a font family name and its bundled asset. */
export type IconFont = { name: string; font: number };

/**
 * Icon font for Material Symbols on Android. iOS draws SF Symbols natively, so nothing is bundled
 * here; Android resolves `icon-font.android.ts` instead.
 */
export const iconFont: IconFont | null = null;
