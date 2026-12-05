// Android: the app's accent (periwinkle tint) as AppTheme's `colorAccent`, light in values/ and dark in
// values-night/. The system date and time pickers (@react-native-community/datetimepicker opens the
// platform DatePickerDialog / TimePickerDialog) and React Native's Alert dialogs take their selection
// circle, header and button colours from it; without it they show AppCompat's default teal.
//
// Not the datetimepicker plugin's own options: its dialog styles inherit fixed *Light* parents
// (Theme.AppCompat.Light.Dialog, Widget.Material.Light.TimePicker), so in night mode the pickers would
// turn light. Setting only the accent keeps the DayNight dialogs and also themes the alert dialogs.
const { AndroidConfig, withAndroidColors, withAndroidColorsNight, withAndroidStyles } = require('expo/config-plugins');

const COLOR_NAME = 'appAccent';

/** Sets (or replaces) the accent colour resource. */
function setAccentColor(colors, value) {
  return AndroidConfig.Colors.assignColorValue(colors, { name: COLOR_NAME, value });
}

/** AppTheme's `colorAccent` → the accent colour resource (AppCompat maps it to android:colorAccent). */
function setAccentStyle(styles) {
  return AndroidConfig.Styles.assignStylesValue(styles, {
    add: true,
    parent: AndroidConfig.Styles.getAppThemeGroup(),
    name: 'colorAccent',
    value: `@color/${COLOR_NAME}`,
  });
}

const withAndroidAccentColor = (config, { light, dark } = {}) => {
  if (!light || !dark) throw new Error('with-android-accent-color: both a light and a dark colour are required.');
  config = withAndroidColors(config, (cfg) => {
    cfg.modResults = setAccentColor(cfg.modResults, light);
    return cfg;
  });
  config = withAndroidColorsNight(config, (cfg) => {
    cfg.modResults = setAccentColor(cfg.modResults, dark);
    return cfg;
  });
  return withAndroidStyles(config, (cfg) => {
    cfg.modResults = setAccentStyle(cfg.modResults);
    return cfg;
  });
};

module.exports = withAndroidAccentColor;
module.exports.setAccentColor = setAccentColor;
module.exports.setAccentStyle = setAccentStyle;
module.exports.COLOR_NAME = COLOR_NAME;
