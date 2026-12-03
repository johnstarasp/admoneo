import { Text as RNText, type TextProps } from 'react-native';
import { useTheme, type ColorRole, type TypographyVariant } from '@/theme';

export type AppTextProps = TextProps & {
  variant?: TypographyVariant;
  color?: ColorRole;
};

export function Text({ variant = 'body', color = 'text', style, ...rest }: AppTextProps) {
  const { typography, colors } = useTheme();
  return <RNText {...rest} style={[typography[variant], { color: colors[color] }, style]} />;
}
