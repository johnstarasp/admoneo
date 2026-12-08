import type { AndroidSymbol, SFSymbol } from 'expo-symbols';

/** SF Symbol on iOS; Material Symbol on Android (Rounded: theme/icon-font.android.ts) and web. */
export type IconSpec = { ios: SFSymbol; android: AndroidSymbol };

export const ICONS = {
  alarm: { ios: 'alarm.fill', android: 'alarm' },
  bell: { ios: 'bell.fill', android: 'notifications' },
  repeat: { ios: 'repeat', android: 'repeat' },
  clock: { ios: 'clock', android: 'schedule' },
  gear: { ios: 'gearshape.fill', android: 'settings' },
  plus: { ios: 'plus', android: 'add' },
  check: { ios: 'checkmark', android: 'check' },
  trash: { ios: 'trash', android: 'delete' },
  snooze: { ios: 'moon.zzz.fill', android: 'bedtime' },
  'chevron-right': { ios: 'chevron.right', android: 'chevron_right' },
  search: { ios: 'magnifyingglass', android: 'search' },
  calendar: { ios: 'calendar', android: 'calendar_today' },
  minus: { ios: 'minus', android: 'remove' },
  close: { ios: 'xmark', android: 'close' },
} satisfies Record<string, IconSpec>;

export type IconName = keyof typeof ICONS;
