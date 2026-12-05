import { Text as RNText, type TextProps } from 'react-native';
import { useTheme, type ColorRole, type TypographyVariant } from '@/theme';
import { TEXT_SCALE_CAPS } from '@/theme/useTextScale';

export type AppTextProps = TextProps & {
  variant?: TypographyVariant;
  color?: ColorRole;
};

/** Themed text. Grows with the system text size up to its variant's cap (TEXT_SCALE_CAPS); callers may override. */
export function Text({ variant = 'body', color = 'text', style, maxFontSizeMultiplier, ...rest }: AppTextProps) {
  const { typography, colors } = useTheme();
  return (
    <RNText
      {...rest}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? TEXT_SCALE_CAPS[variant]}
      style={[typography[variant], { color: colors[color] }, style]}
    />
  );
}
