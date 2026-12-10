import type { ComponentRef, Ref } from 'react';
import { Text as RNText, type TextProps } from 'react-native';
import { useLocale } from '@/i18n/use-locale';
import { useTheme, type ColorRole, type TypographyVariant } from '@/theme';
import { TEXT_SCALE_CAPS } from '@/theme/useTextScale';

import { uppercase } from './text-case';

export type AppTextProps = TextProps & {
  variant?: TypographyVariant;
  color?: ColorRole;
  ref?: Ref<ComponentRef<typeof RNText>>;
};

/** Themed text. Grows with the system text size up to its variant's cap (TEXT_SCALE_CAPS); callers may override. */
export const Text = ({
  variant = 'body',
  color = 'text',
  style,
  maxFontSizeMultiplier,
  children,
  ...rest
}: AppTextProps) => {
  const { typography, colors } = useTheme();
  const { lang } = useLocale();
  // Only plain string children are uppercased; screen readers get the original text.
  const shout = variant === 'overline' && typeof children === 'string';
  return (
    <RNText
      {...rest}
      accessibilityLabel={
        rest.accessibilityLabel ?? (shout ? children : undefined)
      }
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? TEXT_SCALE_CAPS[variant]}
      style={[typography[variant], { color: colors[color] }, style]}
    >
      {shout ? uppercase(children, lang) : children}
    </RNText>
  );
};
