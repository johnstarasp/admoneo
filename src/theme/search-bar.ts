import type { ColorRole } from './colors';

/**
 * The native iOS header search bar's colours (react-native-screens `headerSearchBarOptions`). UIKit draws the
 * placeholder and magnifier itself; on its default translucent field they faded in dark mode, so the field gets the
 * theme's solid search colour, which keeps them readable. hintTextColor / headerIconColor are Android's (unused there:
 * Android searches in a field in the list).
 */
export const searchBarColors = (colors: Record<ColorRole, string>) => ({
  barTintColor: colors.searchField,
  textColor: colors.text,
  tintColor: colors.tint,
  hintTextColor: colors.searchPlaceholder,
  headerIconColor: colors.searchPlaceholder,
});
