import { Text as RNText, type TextProps } from "react-native";
import { useLocale } from "@/i18n/use-locale";
import type { Language } from "@/i18n";
import { useTheme, type ColorRole, type TypographyVariant } from "@/theme";
import { TEXT_SCALE_CAPS } from "@/theme/useTextScale";

export type AppTextProps = TextProps & {
  variant?: TypographyVariant;
  color?: ColorRole;
};

/**
 * Locale-aware uppercase for the overline variant. Greek capitals carry no tonos (acute), but keep
 * the dialytika (ΐ → Ϊ), which `toLocaleUpperCase('el')` alone gets inconsistent across engines.
 */
export function uppercase(text: string, lang: Language): string {
  const upper = text.toLocaleUpperCase(lang);
  if (lang !== "el") return upper;
  return upper
    .normalize("NFD")
    .replace(/\u0301/g, "")
    .normalize("NFC");
}

/** Themed text. Grows with the system text size up to its variant's cap (TEXT_SCALE_CAPS); callers may override. */
export function Text({
  variant = "body",
  color = "text",
  style,
  maxFontSizeMultiplier,
  children,
  ...rest
}: AppTextProps) {
  const { typography, colors } = useTheme();
  const { lang } = useLocale();
  // Only plain string children are uppercased; screen readers get the original text.
  const shout = variant === "overline" && typeof children === "string";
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
}
