import { Platform } from 'react-native';
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';

import { useTheme, type ColorRole } from '@/theme';

import { iconFont } from '@/theme/icon-font';
import { ICON_SCALE_CAP, scaledSize, useTextScale } from '@/theme/useTextScale';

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

/**
 * A decorative, theme-tinted symbol. Always hidden from assistive tech: label the control instead.
 * Grows with the system text size (up to ICON_SCALE_CAP) to keep pace with the text beside it; `fixedSize` opts out.
 */
export function Icon({
  name,
  size: baseSize = 22,
  color = 'text',
  fixedSize = false,
}: {
  name: IconName;
  size?: number;
  color?: ColorRole;
  fixedSize?: boolean;
}) {
  const { colors } = useTheme();
  const { fontScale } = useTextScale();
  const size = fixedSize ? baseSize : scaledSize(baseSize, fontScale, ICON_SCALE_CAP);
  const spec: IconSpec = ICONS[name];
  // Android draws the Material Symbol as a font glyph that the OS already scales by fontScale (sp), inside a
  // box of `size` dp: pass the size divided by fontScale and set the box explicitly, so the glyph is exactly
  // `size` and never outgrows (and clips in) its box.
  const textGlyph = Platform.OS === 'android' && fontScale > 0 && fontScale !== 1;
  return (
    <SymbolView
      name={{ ios: spec.ios, android: spec.android, web: spec.android }}
      size={textGlyph ? size / fontScale : size}
      style={textGlyph ? { width: size, height: size } : undefined}
      tintColor={colors[color]}
      weight={iconFont ? { ios: 'unspecified', android: iconFont } : undefined}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    />
  );
}
