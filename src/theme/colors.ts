import { neutrals, palette } from './palette';

export type Scheme = 'light' | 'dark';

export type ColorRole =
  | 'tint'
  | 'onTint'
  | 'background'
  | 'card'
  | 'cardPressed'
  | 'text'
  | 'textMuted'
  | 'separator'
  | 'alarm'
  | 'notification'
  | 'repeat'
  | 'done'
  | 'overdue'
  | 'heroBackground'
  | 'onHero'
  | 'onHeroMuted'
  | 'heroAction'
  | 'chipAlarmBg'
  | 'chipNotificationBg'
  | 'chipRepeatBg'
  | 'switchThumb'
  | 'switchTrackOff'
  | 'searchField'
  | 'searchPlaceholder'
  /** The dim behind a sheet or a dialog; carries its own alpha (#RRGGBBAA). */
  | 'scrim';

export type ColorOptions = { platform: 'ios' | 'android'; highContrast: boolean };

export function getColors(scheme: Scheme, opts: ColorOptions): Record<ColorRole, string> {
  const dark = scheme === 'dark';
  const android = opts.platform === 'android';
  const hc = opts.highContrast;
  const s = scheme;
  const p = palette;
  const n = neutrals;

  const darkSurface = android ? 'androidDark' : 'iosDark';
  const surface = dark ? darkSurface : 'light';

  const textMuted = dark
    ? hc ? n.textMuted.darkHighContrast : n.textMuted.dark
    : hc ? n.textMuted.lightHighContrast : n.textMuted.light;
  const searchPlaceholder = dark
    ? hc ? n.searchPlaceholder.darkHighContrast : n.searchPlaceholder.dark
    : hc ? n.searchPlaceholder.lightHighContrast : n.searchPlaceholder.light;
  const separator = dark
    ? hc ? n.separator.darkHighContrast : n.separator.dark
    : hc ? n.separator.lightHighContrast : n.separator.light;

  return {
    tint: p.tint[s],
    onTint: p.onTint[s],
    background: p.background[surface],
    card: p.card[surface],
    cardPressed: p.cardPressed[surface],
    text: dark ? n.white : n.black,
    textMuted,
    separator,
    alarm: p.alarm[s],
    notification: p.notification[s],
    repeat: p.repeat[s],
    done: p.done[s],
    overdue: p.overdue[s],
    heroBackground: p.heroBackground[s],
    onHero: p.onHero[s],
    onHeroMuted: p.onHeroMuted[s],
    heroAction: p.heroAction[s],
    chipAlarmBg: p.chipAlarmBg[s],
    chipNotificationBg: p.chipNotificationBg[s],
    chipRepeatBg: p.chipRepeatBg[s],
    switchThumb: n.white,
    switchTrackOff: n.switchTrackOff[s],
    searchField: p.searchField[opts.platform][s],
    searchPlaceholder,
    scrim: n.scrim[s],
  };
}
