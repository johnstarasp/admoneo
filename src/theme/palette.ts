/** Raw colour values. The only place hex literals live. */

type Pair = { readonly light: string; readonly dark: string };
type Surface = { readonly light: string; readonly iosDark: string; readonly androidDark: string };

/** The accent and surface colours; neutrals (text, muted, separators) live in `neutrals`. */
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
  /** Search field fill: white on iOS (as the native bar), lavender on Android (as before); a lifted solid surface in dark. */
  readonly searchField: { readonly ios: Pair; readonly android: Pair };
};

/** Shared neutrals. */
export const neutrals = {
  white: '#FFFFFF',
  black: '#000000',
  /** Fully transparent: the Lock Screen widgets' container background (the system draws its own). */
  transparent: '#00000000',

  /**
   * Dims the screen behind a sheet or a dialog. Light: black at 40%. Dark: black at 72%, since the dark screens are
   * already near black and a 40% dim barely shows on them.
   */
  scrim: { light: '#00000066', dark: '#000000B8' },

  /** Switch off-state track; >=3:1 against the white thumb (WCAG 1.4.11). */
  switchTrackOff: { light: '#8E8E93', dark: '#636366' },

  textMuted: {
    light: '#6C6C70',
    lightHighContrast: '#48484A',
    dark: '#AEAEB2',
    darkHighContrast: '#D1D1D6',
  },
  /**
   * Android's in-list search field placeholder: brighter than textMuted in dark so an empty field reads clearly. iOS's
   * native header search bar cannot take it (UIKit draws its own placeholder grey).
   */
  searchPlaceholder: {
    light: '#5A5A5F',
    lightHighContrast: '#48484A',
    dark: '#C7C7CC',
    darkHighContrast: '#E5E5EA',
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

/** The app's one palette (periwinkle). */
export const palette: PaletteValues = {
  tint: { light: '#8E5BB8', dark: '#B4AEF5' },
  onTint: { light: '#FFFFFF', dark: ink },
  heroBackground: { light: '#CCCCFF', dark: '#34306A' },
  onHero: { light: ink, dark: '#E6E6FF' },
  onHeroMuted: { light: inkSoft, dark: '#C9C6F2' },
  heroAction: { light: '#E6E6FF', dark: '#48438A' },
  /**
   * White onTint sits on alarm-filled swipe actions: systemRed (3.6:1) fails, so the text-safe red. Dark uses a soft
   * rose instead of systemRed's orange-red, so it sits with the periwinkle palette (ink on it 7.1:1, on cards 7.1:1).
   */
  alarm: { light: '#D70015', dark: '#F7859B' },
  overdue: { light: '#D70015', dark: '#F7859B' },
  notification: { light: '#5B4E9E', dark: '#A9A4F0' },
  repeat: { light: '#8E5BB8', dark: '#D2B0E6' },
  done: { light: '#6A5ACD', dark: '#9D97F0' },
  background: { light: '#F5F5FF', iosDark: '#0F0E17', androidDark: '#0F0E17' },
  card: { light: '#FFFFFF', iosDark: '#1D1B29', androidDark: '#1D1B29' },
  cardPressed: { light: '#E6E6FF', iosDark: '#2A2740', androidDark: '#2A2740' },
  chipAlarmBg: { light: '#FFE5E3', dark: '#3A1D2C' },
  chipNotificationBg: { light: '#E6E6FF', dark: '#2A2750' },
  chipRepeatBg: { light: '#EFE3F7', dark: '#36264A' },
  searchField: { ios: { light: '#FFFFFF', dark: '#2A2740' }, android: { light: '#E6E6FF', dark: '#2A2740' } },
};

/**
 * Brand mark colours (logo D: a cat peeking over a note). Mirrors assets/brand/*.svg, the app icons and app.json;
 * scripts/brand/render-brand.mts renders every icon from these and src/components/launch/geometry.ts.
 */
export const brand = {
  /** Icon and mark background (light); also the Android adaptive icon background (app.json). */
  cream: '#F4EEDF',
  /** The cat. */
  ink: '#1F1B2D',
  /** The left eye and the note card. */
  peri: '#9AA8FC',
  /** The right eye, the nose and the checked box. */
  amber: '#F2B33D',
  /** The launch paw's bean pads (lilac). */
  bean: '#C9B8F5',
  /** Dark variant: tile background, cat (darker than the tile so it still reads) and card. */
  darkTile: '#2B2647',
  darkInk: '#0F0C19',
  darkCard: '#8F9BF5',
  /** The Android notification accent (app.json) and the widget countdown accent: the brand violet. */
  check: '#9572CC',
  /** Native splash background (app.json expo-splash-screen); the launch overlay starts on it. */
  splashBackground: { light: '#F5F5FF', dark: '#0F0E17' },
} as const;

/**
 * Empty-state illustrations: flat shapes straight on the screen background (no backdrop), the brand gradient on the
 * hero shape. Each pair keeps the shapes apart from the screen and from each other in its scheme (white paper with a
 * lavender edge in light, lifted violet paper in dark).
 */
export const illustration = {
  /** The screen background (palette.background), for the gaps one shape cuts into another (as in the logo). */
  cutout: { light: palette.background.light, dark: palette.background.iosDark },
  /** The hero shape's gradient (the cat's note, the lens ring, the pencil, a lid, a tag). */
  gradientStart: { light: '#9AA8FC', dark: '#8C9BFA' },
  gradientEnd: { light: '#C67EE1', dark: '#B474DB' },
  /** Paper: cards, notes, the calendar page, the clock face. */
  paper: { light: '#FFFFFF', dark: '#383360' },
  /** A sheet behind the front one. */
  paperBack: { light: '#F3F1FF', dark: '#2C2850' },
  /** Paper outlines. */
  paperEdge: { light: '#D6D3F5', dark: '#565089' },
  /** Placeholder text lines and grid cells. */
  line: { light: '#DCDDFF', dark: '#5B5594' },
  /** Strong marks: the check, the clock hands, the pencil point. */
  accent: { light: '#9572CC', dark: '#C9B5F7' },
  /** Soft fills: title bars, a highlighted cell, the folder's back. */
  accentSoft: { light: '#D2D4FF', dark: '#6A60B8' },
  /** Light marks on the hero shape (the note's lines, a title bar).*/
  mark: { light: '#FFFFFF', dark: '#F1EFFF' },
  /** The brand cat (All clear): ink on light; a deep purple on dark, so it stays visible on the near-black screen. */
  cat: { light: '#1F1B2D', dark: '#2B2647' },
  /** The cat's periwinkle eye. */
  catEye: { light: '#9AA8FC', dark: '#A9B4FF' },
  /** The cat's amber eye and nose, and the ticked boxes. */
  amber: { light: '#F2B33D', dark: '#F5C25E' },
  /** Sparkles and dots around the shapes. */
  sparkle: { light: '#C67EE1', dark: '#DDA9F0' },
  sparkleAlt: { light: '#9AA8FC', dark: '#A9B4FF' },
  /** The calm moon beside All clear. */
  moon: { light: '#B9A8F2', dark: '#E4DBFF' },
  /** Soft ground shadow under the shapes (carries its own alpha). */
  shadow: { light: '#4A2F8A1F', dark: '#00000066' },
} as const;
