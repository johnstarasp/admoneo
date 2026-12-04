import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';

import { useTheme, type ColorRole } from '@/theme';

import { iconFont } from '@/theme/icon-font';

/** SF Symbol on iOS; Material Symbol on Android (Rounded: theme/icon-font.android.ts) and web. */
type IconSpec = { ios: SFSymbol; android: AndroidSymbol };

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

/** A decorative, theme-tinted symbol. Always hidden from assistive tech: label the control instead. */
export function Icon({ name, size = 22, color = 'text' }: { name: IconName; size?: number; color?: ColorRole }) {
  const { colors } = useTheme();
  const spec: IconSpec = ICONS[name];
  return (
    <SymbolView
      name={{ ios: spec.ios, android: spec.android, web: spec.android }}
      size={size}
      tintColor={colors[color]}
      weight={iconFont ? { ios: 'unspecified', android: iconFont } : undefined}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    />
  );
}
