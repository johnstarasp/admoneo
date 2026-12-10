import type { ColorRole } from './colors';

/**
 * The native iOS header search bar's colours (react-native-screens `headerSearchBarOptions`). On iOS only the field
 * (barTintColor), the typed text and the cursor/cancel tint can be set: UIKit draws the placeholder and magnifier in
 * its own grey for the bar's appearance, so they stay readable only while the header follows the app's scheme
 * (`headerUserInterfaceStyle` in the stack options). The field gets the theme's solid search colour, which UIKit's grey
 * reads on in both schemes. (`hintTextColor` / `headerIconColor` are Android-only; Android searches in a field in the list.)
 */
export const searchBarColors = (colors: Record<ColorRole, string>) => ({
  barTintColor: colors.searchField,
  textColor: colors.text,
  tintColor: colors.tint,
});
