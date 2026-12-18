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
  'chevron-down': { ios: 'chevron.down', android: 'expand_more' },
  search: { ios: 'magnifyingglass', android: 'search' },
  calendar: { ios: 'calendar', android: 'calendar_today' },
  minus: { ios: 'minus', android: 'remove' },
  close: { ios: 'xmark', android: 'close' },
  note: { ios: 'note.text', android: 'sticky_note_2' },
  pin: { ios: 'pin', android: 'push_pin' },
  'pin-slash': { ios: 'pin.slash', android: 'keep_off' },
  archive: { ios: 'archivebox', android: 'archive' },
  unarchive: { ios: 'tray.and.arrow.up', android: 'unarchive' },
  tag: { ios: 'tag', android: 'sell' },
  drag: { ios: 'line.3.horizontal', android: 'drag_indicator' },
  sort: { ios: 'arrow.up.arrow.down', android: 'swap_vert' },
  edit: { ios: 'pencil', android: 'edit' },
  checkbox: { ios: 'square', android: 'check_box_outline_blank' },
  'checkbox-checked': { ios: 'checkmark.square.fill', android: 'check_box' },
  more: { ios: 'ellipsis.circle', android: 'more_horiz' },
  select: { ios: 'checkmark.circle', android: 'check_circle' },
  sparkles: { ios: 'sparkles', android: 'auto_awesome' },
} satisfies Record<string, IconSpec>;

export type IconName = keyof typeof ICONS;
