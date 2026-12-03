import { type ConfigPlugin, WarningAggregator, withInfoPlist } from 'expo/config-plugins';

export const USAGE_KEY = 'NSAlarmKitUsageDescription';
export const USAGE_EN = 'Lets your reminders ring like an alarm, even on silent.';
export const USAGE_EL =
  'Επιτρέπει στις υπενθυμίσεις σου να χτυπούν σαν ξυπνητήρι, ακόμη και στο αθόρυβο.';

/**
 * Adds the Greek usage string through the app config's documented `locales` field
 * (https://docs.expo.dev/guides/localization/#translating-app-metadata). Prebuild's
 * built-in iOS `withLocales` mod then writes `el.lproj/InfoPlist.strings` and adds
 * it to the Xcode project, so no dangerous mod is needed.
 */
const withGreekUsageDescription: ConfigPlugin = (config) => {
  const locales = { ...config.locales };
  const el = locales.el;
  if (typeof el === 'string') {
    // A JSON file path: we can't merge into it at config time without I/O; ask for the key there.
    WarningAggregator.addWarningIOS(
      'alarm-kit',
      `locales.el points to "${el}"; add ios.${USAGE_KEY} there to localize the AlarmKit prompt.`
    );
    return config;
  }
  const ios: Record<string, unknown> = { ...(el?.ios ?? {}) };
  ios[USAGE_KEY] = USAGE_EL;
  locales.el = { ...el, ios };
  return { ...config, locales };
};

/** AlarmKit refuses to schedule without NSAlarmKitUsageDescription in Info.plist. */
const withAlarmKit: ConfigPlugin = (config) => {
  config = withInfoPlist(config, (cfg) => {
    cfg.modResults[USAGE_KEY] = USAGE_EN;
    return cfg;
  });
  return withGreekUsageDescription(config);
};

export default withAlarmKit;
