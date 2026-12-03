/** Raw colour values. The only place hex literals live. */

export type PaletteName = 'periwinkle' | 'orange';

export const PALETTE_NAMES: readonly PaletteName[] = ['periwinkle', 'orange'];

type Pair = { readonly light: string; readonly dark: string };
type Surface = { readonly light: string; readonly iosDark: string; readonly androidDark: string };

/** The colours that differ between palettes; neutrals (text, muted, separators) are shared. */
export type PaletteValues = {
  readonly tint: Pair;
  /** Text and icons on a tint (or done / alarm) fill. */
  readonly onTint: Pair;
  readonly heroBackground: Pair;
  readonly onHero: Pair;
  readonly onHeroMuted: Pair;
  /** Secondary buttons on the hero card. */
  readonly heroAction: Pair;
  readonly alarm: Pair;
  /** Text-safe red for overdue times. */
  readonly overdue: Pair;
  readonly notification: Pair;
  readonly repeat: Pair;
  readonly done: Pair;
  readonly background: Surface;
  readonly card: Surface;
  readonly cardPressed: Surface;
  readonly chipAlarmBg: Pair;
  readonly chipNotificationBg: Pair;
  readonly chipRepeatBg: Pair;
};

/** Shared neutrals. */
export const neutrals = {
  white: '#FFFFFF',
  black: '#000000',

  /** Switch off-state track; >=3:1 against the white thumb (WCAG 1.4.11). */
  switchTrackOff: { light: '#8E8E93', dark: '#636366' },

  textMuted: {
    light: '#6C6C70',
    lightHighContrast: '#48484A',
    dark: '#AEAEB2',
    darkHighContrast: '#D1D1D6',
  },
  separator: {
    light: '#C6C6C8',
    lightHighContrast: '#8E8E93',
    dark: '#38383A',
    darkHighContrast: '#636366',
  },
} as const;

const ink = '#1C1C1E';
const inkSoft = '#3A3A3C';

const orange: PaletteValues = {
  tint: { light: '#FF9500', dark: '#FF9F0A' },
  onTint: { light: ink, dark: ink },
  heroBackground: { light: '#FF9500', dark: '#FF9F0A' },
  onHero: { light: ink, dark: ink },
  onHeroMuted: { light: inkSoft, dark: inkSoft },
  /** The tint blended ~38% toward white. */
  heroAction: { light: '#FFBD61', dark: '#FFC467' },
  alarm: { light: '#FF3B30', dark: '#FF453A' },
  /** systemRed fails 4.5:1 on white. */
  overdue: { light: '#D70015', dark: '#FF453A' },
  notification: { light: '#007AFF', dark: '#0A84FF' },
  repeat: { light: '#AF52DE', dark: '#BF5AF2' },
  done: { light: '#34C759', dark: '#30D158' },
  background: { light: '#F2F2F7', iosDark: '#000000', androidDark: '#121212' },
  card: { light: '#FFFFFF', iosDark: '#1C1C1E', androidDark: '#1E1E1E' },
  cardPressed: { light: '#E5E5EA', iosDark: '#2C2C2E', androidDark: '#2A2A2A' },
  chipAlarmBg: { light: '#FFE5E3', dark: '#3D1B19' },
  chipNotificationBg: { light: '#DCEBFF', dark: '#13283F' },
  chipRepeatBg: { light: '#F1E3FA', dark: '#2D1B3A' },
};

const periwinkle: PaletteValues = {
  tint: { light: '#8E5BB8', dark: '#B4AEF5' },
  onTint: { light: '#FFFFFF', dark: ink },
  heroBackground: { light: '#CCCCFF', dark: '#34306A' },
  onHero: { light: ink, dark: '#E6E6FF' },
  onHeroMuted: { light: inkSoft, dark: '#C9C6F2' },
  heroAction: { light: '#E6E6FF', dark: '#48438A' },
  /** White onTint sits on alarm-filled swipe actions: systemRed (3.6:1) fails, so the text-safe red. */
  alarm: { light: '#D70015', dark: '#FF453A' },
  overdue: { light: '#D70015', dark: '#FF453A' },
  notification: { light: '#5B4E9E', dark: '#A9A4F0' },
  repeat: { light: '#8E5BB8', dark: '#D2B0E6' },
  done: { light: '#6A5ACD', dark: '#9D97F0' },
  background: { light: '#F5F5FF', iosDark: '#0F0E17', androidDark: '#0F0E17' },
  card: { light: '#FFFFFF', iosDark: '#1D1B29', androidDark: '#1D1B29' },
  cardPressed: { light: '#E6E6FF', iosDark: '#2A2740', androidDark: '#2A2740' },
  chipAlarmBg: { light: '#FFE5E3', dark: '#3D1B19' },
  chipNotificationBg: { light: '#E6E6FF', dark: '#2A2750' },
  chipRepeatBg: { light: '#EFE3F7', dark: '#36264A' },
};

export const palettes: Readonly<Record<PaletteName, PaletteValues>> = { orange, periwinkle };

/**
 * Brand mark colours, sampled from the Stitch concept A reference (logo, app icon, launch animation).
 * Mirrors assets/brand/*.svg and app.json.
 */
export const brand = {
  /** Icon gradient, top-left (cornflower periwinkle). */
  gradientStart: '#9AA8FC',
  /** Icon gradient, bottom-right (pink-violet); also the ring around the check badge in the animation. */
  gradientEnd: '#C67EE1',
  /** Midpoint of the gradient: the Android adaptive icon background colour (app.json). */
  gradientMid: '#B093EE',
  /** The bell and ripples. */
  mark: '#FFFFFF',
  /** The alarm-clock bells (ears) behind the dome: pale lavender-white. */
  ear: '#CDD1FF',
  /** Check badge fill: pale lavender. */
  badge: '#D2D4FF',
  /** The check inside the badge; also the Android notification accent (app.json). */
  check: '#9572CC',
  /** SVG mask "hide" value (luminance masks), not a visible colour. */
  knockout: '#000000',
  /**
   * Native splash + launch overlay background (app.json expo-splash-screen), by system scheme. The periwinkle
   * background, fixed so the hand-off is invisible whatever palette the user picked.
   */
  launchBackground: { light: periwinkle.background.light, dark: periwinkle.background.iosDark },
  /** Draw-on outline strokes in the launch animation: the darker gradient stop on light, the mark on dark. */
  launchOutline: { light: '#C67EE1', dark: '#FFFFFF' },
  /** Soft halo behind the tile during the bell swing. */
  launchGlow: '#B093EE',
} as const;
