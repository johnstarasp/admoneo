import { Platform } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { useTheme, type ColorRole } from '@/theme';

import { iconFont } from '@/theme/icon-font';
import { ICON_SCALE_CAP, scaledSize, useTextScale } from '@/theme/useTextScale';

import { ICONS, type IconName, type IconSpec } from './icons';

export type { IconName } from './icons';

/**
 * A decorative, theme-tinted symbol. Always hidden from assistive tech: label the control instead.
 * Grows with the system text size (up to ICON_SCALE_CAP) to keep pace with the text beside it; `fixedSize` opts out.
 */
type IconProps = {
  /** An icon from ICONS, or a raw spec (e.g. a category icon). */
  name: IconName | IconSpec;
  size?: number;
  color?: ColorRole;
  /** A colour outside the theme roles (a category accent); wins over `color`. */
  tint?: string;
  fixedSize?: boolean;
};

export const Icon = ({
  name,
  size: baseSize = 22,
  color = 'text',
  tint,
  fixedSize = false,
}: IconProps) => {
  const { colors } = useTheme();
  const { fontScale } = useTextScale();
  const size = fixedSize ? baseSize : scaledSize(baseSize, fontScale, ICON_SCALE_CAP);
  const spec: IconSpec = typeof name === 'string' ? ICONS[name] : name;
  // Android draws the Material Symbol as a font glyph that the OS already scales by fontScale (sp), inside a
  // box of `size` dp: pass the size divided by fontScale and set the box explicitly, so the glyph is exactly
  // `size` and never outgrows (and clips in) its box.
  const textGlyph = Platform.OS === 'android' && fontScale > 0 && fontScale !== 1;
  return (
    <SymbolView
      name={{ ios: spec.ios, android: spec.android, web: spec.android }}
      size={textGlyph ? size / fontScale : size}
      style={textGlyph ? { width: size, height: size } : undefined}
      tintColor={tint ?? colors[color]}
      weight={iconFont ? { ios: 'unspecified', android: iconFont } : undefined}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    />
  );
};
