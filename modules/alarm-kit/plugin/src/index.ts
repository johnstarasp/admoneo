import {
  type AndroidConfig,
  type ConfigPlugin,
  WarningAggregator,
  withAndroidManifest,
  withInfoPlist,
} from 'expo/config-plugins';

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

// ---------------------------------------------------------------------------------------------
// Android: permissions, receivers and the full-screen alarm activity of modules/alarm-kit/android.

type AndroidManifest = AndroidConfig.Manifest.AndroidManifest;
type ManifestApplication = AndroidConfig.Manifest.ManifestApplication;
type ManifestActivity = AndroidConfig.Manifest.ManifestActivity;
type ManifestReceiver = NonNullable<ManifestApplication['receiver']>[number];
/** `uses-permission` with the `maxSdkVersion` attribute the config-plugins type does not list. */
type UsesPermission = { $: { 'android:name': string; 'android:maxSdkVersion'?: string } };

const ANDROID_PACKAGE = 'expo.modules.alarmkit';

/**
 * - USE_EXACT_ALARM: API 33+, granted at install for alarm-clock apps (Play Console declaration).
 * - SCHEDULE_EXACT_ALARM: API 31–32 only (user-grantable "Alarms & reminders"); 33+ uses the above.
 * - USE_FULL_SCREEN_INTENT: the alarm screen over the lock screen (API 34+: special app access).
 * - POST_NOTIFICATIONS, RECEIVE_BOOT_COMPLETED, WAKE_LOCK, VIBRATE. No foreground service.
 */
export const ANDROID_PERMISSIONS: readonly UsesPermission[] = [
  { $: { 'android:name': 'android.permission.USE_EXACT_ALARM' } },
  { $: { 'android:name': 'android.permission.SCHEDULE_EXACT_ALARM', 'android:maxSdkVersion': '32' } },
  { $: { 'android:name': 'android.permission.USE_FULL_SCREEN_INTENT' } },
  { $: { 'android:name': 'android.permission.POST_NOTIFICATIONS' } },
  { $: { 'android:name': 'android.permission.RECEIVE_BOOT_COMPLETED' } },
  { $: { 'android:name': 'android.permission.WAKE_LOCK' } },
  { $: { 'android:name': 'android.permission.VIBRATE' } },
];

export const RECEIVERS = [
  `${ANDROID_PACKAGE}.AlarmReceiver`,
  `${ANDROID_PACKAGE}.AlarmActionReceiver`,
  `${ANDROID_PACKAGE}.BootReceiver`,
] as const;

/**
 * Broadcasts after which BootReceiver re-registers the stored alarms: reboot, wall-clock and
 * time-zone changes, app update (alarms are dropped), and an exact-alarm grant on API 31–32
 * (recommended by https://developer.android.com/develop/background-work/services/alarms/schedule).
 * All are protected system broadcasts, so the receiver stays `exported="false"` (as
 * expo-notifications' boot receiver does). LOCKED_BOOT_COMPLETED is only delivered to
 * direct-boot-aware receivers; listed so enabling direct boot later needs no manifest change.
 */
export const BOOT_ACTIONS = [
  'android.intent.action.BOOT_COMPLETED',
  'android.intent.action.LOCKED_BOOT_COMPLETED',
  'android.intent.action.TIME_SET',
  'android.intent.action.TIMEZONE_CHANGED',
  'android.intent.action.MY_PACKAGE_REPLACED',
  'android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED',
] as const;

export const ALARM_ACTIVITY = `${ANDROID_PACKAGE}.AlarmActivity`;

function receiverEntry(name: string): ManifestReceiver {
  const entry: ManifestReceiver = { $: { 'android:name': name, 'android:enabled': 'true', 'android:exported': 'false' } };
  if (name === `${ANDROID_PACKAGE}.BootReceiver`) {
    entry['intent-filter'] = [{ action: BOOT_ACTIONS.map((a) => ({ $: { 'android:name': a } })) }];
  }
  return entry;
}

/**
 * Full-screen alarm UI, launched only by our own full-screen intent (not exported). Own task
 * (`singleInstance`, empty affinity) so finishing it never surfaces the app; hidden from Recents.
 */
const alarmActivity: ManifestActivity = {
  $: {
    'android:name': ALARM_ACTIVITY,
    'android:exported': 'false',
    'android:showWhenLocked': 'true',
    'android:turnScreenOn': 'true',
    'android:excludeFromRecents': 'true',
    'android:launchMode': 'singleInstance',
    'android:taskAffinity': '',
    'android:theme': '@style/Theme.AppCompat.DayNight.NoActionBar',
  },
};

/** Adds (or replaces, so it is idempotent) the alarm permissions, receivers and activity. */
export function withAlarmKitManifest(manifest: AndroidManifest): AndroidManifest {
  const ours = new Set(ANDROID_PERMISSIONS.map((p) => p.$['android:name']));
  const kept = (manifest.manifest['uses-permission'] ?? []).filter((p) => !ours.has(p.$['android:name']));
  manifest.manifest['uses-permission'] = [...kept, ...ANDROID_PERMISSIONS.map((p) => ({ $: { ...p.$ } }))];

  const app = manifest.manifest.application?.find((a) => a.$['android:name'] === '.MainApplication') ??
    manifest.manifest.application?.[0];
  if (!app) throw new Error('alarm-kit: AndroidManifest.xml has no <application>');

  const receivers = new Set<string>(RECEIVERS);
  app.receiver = [
    ...(app.receiver ?? []).filter((r) => !receivers.has(r.$['android:name'])),
    ...RECEIVERS.map(receiverEntry),
  ];
  app.activity = [
    ...(app.activity ?? []).filter((a) => a.$['android:name'] !== ALARM_ACTIVITY),
    { $: { ...alarmActivity.$ } },
  ];
  return manifest;
}

/**
 * iOS: AlarmKit refuses to schedule without NSAlarmKitUsageDescription in Info.plist.
 * Android: declares what the Kotlin module needs in AndroidManifest.xml.
 */
const withAlarmKit: ConfigPlugin = (config) => {
  config = withInfoPlist(config, (cfg) => {
    cfg.modResults[USAGE_KEY] = USAGE_EN;
    return cfg;
  });
  config = withAndroidManifest(config, (cfg) => {
    cfg.modResults = withAlarmKitManifest(cfg.modResults);
    return cfg;
  });
  return withGreekUsageDescription(config);
};

export default withAlarmKit;
