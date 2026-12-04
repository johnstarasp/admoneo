// Android: let MainActivity handle font-scale and display-size changes itself. Without `fontScale` and
// `density` in android:configChanges, changing the system text size (or display size) while the app is
// open restarts the activity and loses an unsaved Add / Edit draft. React Native re-lays out on its own
// (useWindowDimensions().fontScale updates), so no restart is needed.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const REQUIRED_CONFIG_CHANGES = ['fontScale', 'density'];

/** Adds the required values to MainActivity's android:configChanges, keeping the rest and never duplicating. */
function addFontScaleConfigChanges(androidManifest) {
  const activity = AndroidConfig.Manifest.getMainActivity(androidManifest);
  if (!activity) return androidManifest;
  const current = (activity.$['android:configChanges'] ?? '').split('|').filter(Boolean);
  const missing = REQUIRED_CONFIG_CHANGES.filter((value) => !current.includes(value));
  activity.$['android:configChanges'] = [...current, ...missing].join('|');
  return androidManifest;
}

const withFontScaleConfigChanges = (config) =>
  withAndroidManifest(config, (cfg) => {
    cfg.modResults = addFontScaleConfigChanges(cfg.modResults);
    return cfg;
  });

module.exports = withFontScaleConfigChanges;
module.exports.addFontScaleConfigChanges = addFontScaleConfigChanges;
module.exports.REQUIRED_CONFIG_CHANGES = REQUIRED_CONFIG_CHANGES;
