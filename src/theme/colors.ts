import { palette } from './palette';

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
  | 'switchTrackOff';

export type ColorOptions = { platform: 'ios' | 'android'; highContrast: boolean };

export function getColors(scheme: Scheme, opts: ColorOptions): Record<ColorRole, string> {
  const dark = scheme === 'dark';
  const android = opts.platform === 'android';
  const hc = opts.highContrast;
  const s = scheme;

  const darkSurface = android ? 'androidDark' : 'iosDark';
  const surface = dark ? darkSurface : 'light';

  const textMuted = dark
    ? hc ? palette.textMuted.darkHighContrast : palette.textMuted.dark
    : hc ? palette.textMuted.lightHighContrast : palette.textMuted.light;
  const separator = dark
    ? hc ? palette.separator.darkHighContrast : palette.separator.dark
    : hc ? palette.separator.lightHighContrast : palette.separator.light;

  return {
    tint: palette.tint[s],
    onTint: palette.ink,
    background: palette.background[surface],
    card: palette.card[surface],
    cardPressed: palette.cardPressed[surface],
    text: dark ? palette.white : palette.black,
    textMuted,
    separator,
    alarm: palette.alarm[s],
    notification: palette.notification[s],
    repeat: palette.repeat[s],
    done: palette.done[s],
    overdue: palette.overdue[s],
    heroBackground: palette.tint[s],
    onHero: palette.ink,
    onHeroMuted: palette.inkSoft,
    heroAction: palette.heroAction[s],
    chipAlarmBg: dark ? palette.chip.alarmDark : palette.chip.alarmLight,
    chipNotificationBg: dark ? palette.chip.notificationDark : palette.chip.notificationLight,
    chipRepeatBg: dark ? palette.chip.repeatDark : palette.chip.repeatLight,
    switchThumb: palette.white,
    switchTrackOff: palette.switchTrackOff[s],
  };
}
