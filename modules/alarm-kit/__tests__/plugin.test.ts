/**
 * @jest-environment node
 */
import type { ExpoConfig } from 'expo/config';
import { compileModsAsync } from 'expo/config-plugins';
import fs from 'fs';
import os from 'os';
import path from 'path';

import withAlarmKit, {
  ALARM_ACTIVITY,
  ANDROID_PERMISSIONS,
  BOOT_ACTIONS,
  RECEIVERS,
  USAGE_EL,
  USAGE_EN,
  USAGE_KEY,
  withAlarmKitManifest,
} from '../plugin/src';

const base: ExpoConfig = { name: 'test', slug: 'test' };

describe('alarm-kit config plugin', () => {
  it('sets the English NSAlarmKitUsageDescription in Info.plist', async () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'alarm-kit-plugin-'));
    const config = await compileModsAsync(withAlarmKit({ ...base }), {
      projectRoot,
      platforms: ['ios'],
      introspect: true,
      assertMissingModProviders: false,
    });
    expect(config.ios?.infoPlist?.[USAGE_KEY]).toBe(USAGE_EN);
  });

  it('is exported from app.plugin.js (the entry app.json uses)', () => {
    const entry: unknown = require('../app.plugin.js');
    expect(typeof entry).toBe('function');
    const config = (entry as typeof withAlarmKit)({ ...base });
    expect(config.locales?.el).toEqual({ ios: { [USAGE_KEY]: USAGE_EL } });
  });

  it('adds the Greek usage string to the el locale', () => {
    const config = withAlarmKit({ ...base });
    expect(config.locales?.el).toEqual({ ios: { [USAGE_KEY]: USAGE_EL } });
  });

  it('keeps existing el strings when merging', () => {
    const config = withAlarmKit({
      ...base,
      locales: { el: { CFBundleDisplayName: 'Υπενθυμίσεις', ios: { NSCameraUsageDescription: 'κάμερα' } } },
    });
    expect(config.locales?.el).toEqual({
      CFBundleDisplayName: 'Υπενθυμίσεις',
      ios: { NSCameraUsageDescription: 'κάμερα', [USAGE_KEY]: USAGE_EL },
    });
  });
});

type Manifest = Parameters<typeof withAlarmKitManifest>[0];
type Node = { $: Record<string, string | undefined>; 'intent-filter'?: { action?: { $: { 'android:name': string } }[] }[] };

function baseManifest(): Manifest {
  return {
    manifest: {
      $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
      'uses-permission': [
        { $: { 'android:name': 'android.permission.INTERNET' } },
        { $: { 'android:name': 'android.permission.VIBRATE' } },
      ],
      queries: [],
      application: [
        {
          $: { 'android:name': '.MainApplication' },
          activity: [{ $: { 'android:name': '.MainActivity', 'android:exported': 'true' } }],
          receiver: [{ $: { 'android:name': 'other.Receiver' } }],
        },
      ],
    },
  };
}

const permissionsOf = (m: Manifest) => (m.manifest['uses-permission'] ?? []).map((p) => p.$ as Record<string, string>);
const app = (m: Manifest) => m.manifest.application![0];
const receiver = (m: Manifest, name: string) =>
  (app(m).receiver as Node[] | undefined)?.filter((r) => r.$['android:name'] === name) ?? [];
const actionsOf = (node: Node) => (node['intent-filter'] ?? []).flatMap((f) => f.action ?? []).map((a) => a.$['android:name']);

describe('alarm-kit config plugin (Android manifest)', () => {
  it('declares every alarm permission once, SCHEDULE_EXACT_ALARM only up to API 32', () => {
    const perms = permissionsOf(withAlarmKitManifest(baseManifest()));
    const names = perms.map((p) => p['android:name']);
    for (const name of [
      'android.permission.USE_EXACT_ALARM',
      'android.permission.SCHEDULE_EXACT_ALARM',
      'android.permission.USE_FULL_SCREEN_INTENT',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.RECEIVE_BOOT_COMPLETED',
      'android.permission.WAKE_LOCK',
      'android.permission.VIBRATE',
    ]) {
      expect(names.filter((n) => n === name)).toHaveLength(1);
    }
    expect(names).toContain('android.permission.INTERNET');
    expect(perms.find((p) => p['android:name'] === 'android.permission.SCHEDULE_EXACT_ALARM')).toEqual({
      'android:name': 'android.permission.SCHEDULE_EXACT_ALARM',
      'android:maxSdkVersion': '32',
    });
    expect(perms.filter((p) => p['android:maxSdkVersion'] !== undefined)).toHaveLength(1);
    expect(ANDROID_PERMISSIONS).toHaveLength(7);
  });

  it('registers the alarm, action and boot receivers, not exported', () => {
    const m = withAlarmKitManifest(baseManifest());
    expect(RECEIVERS).toEqual([
      'expo.modules.alarmkit.AlarmReceiver',
      'expo.modules.alarmkit.AlarmActionReceiver',
      'expo.modules.alarmkit.BootReceiver',
    ]);
    for (const name of RECEIVERS) {
      const found = receiver(m, name);
      expect(found).toHaveLength(1);
      expect(found[0].$).toMatchObject({ 'android:exported': 'false', 'android:enabled': 'true' });
    }
    expect(actionsOf(receiver(m, 'expo.modules.alarmkit.AlarmReceiver')[0])).toEqual([]);
    expect(actionsOf(receiver(m, 'expo.modules.alarmkit.AlarmActionReceiver')[0])).toEqual([]);
    expect(receiver(m, 'other.Receiver')).toHaveLength(1);
  });

  it('lets the boot receiver hear boot, clock, time-zone, update and exact-alarm grant broadcasts', () => {
    const boot = receiver(withAlarmKitManifest(baseManifest()), 'expo.modules.alarmkit.BootReceiver')[0];
    expect(actionsOf(boot)).toEqual([...BOOT_ACTIONS]);
    expect(BOOT_ACTIONS).toEqual([
      'android.intent.action.BOOT_COMPLETED',
      'android.intent.action.LOCKED_BOOT_COMPLETED',
      'android.intent.action.TIME_SET',
      'android.intent.action.TIMEZONE_CHANGED',
      'android.intent.action.MY_PACKAGE_REPLACED',
      'android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED',
    ]);
  });

  it('adds the full-screen alarm activity over the lock screen', () => {
    const activities = app(withAlarmKitManifest(baseManifest())).activity ?? [];
    const alarm = activities.filter((a) => a.$['android:name'] === ALARM_ACTIVITY);
    expect(alarm).toHaveLength(1);
    expect(alarm[0].$).toEqual({
      'android:name': 'expo.modules.alarmkit.AlarmActivity',
      'android:exported': 'false',
      'android:showWhenLocked': 'true',
      'android:turnScreenOn': 'true',
      'android:excludeFromRecents': 'true',
      'android:launchMode': 'singleInstance',
      'android:taskAffinity': '',
      'android:theme': '@style/Theme.AppCompat.DayNight.NoActionBar',
    });
    expect(activities.map((a) => a.$['android:name'])).toContain('.MainActivity');
  });

  it('is idempotent (prebuild without --clean runs it again)', () => {
    const once = withAlarmKitManifest(baseManifest());
    const twice = withAlarmKitManifest(JSON.parse(JSON.stringify(once)) as Manifest);
    expect(twice).toEqual(once);
  });

  it('applies the manifest changes through the android mod', async () => {
    const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'alarm-kit-plugin-android-'));
    const manifestDir = path.join(projectRoot, 'android', 'app', 'src', 'main');
    fs.mkdirSync(manifestDir, { recursive: true });
    fs.writeFileSync(
      path.join(manifestDir, 'AndroidManifest.xml'),
      '<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application android:name=".MainApplication"/></manifest>'
    );
    await compileModsAsync(withAlarmKit({ ...base, android: { package: 'com.example' } }), {
      projectRoot,
      platforms: ['android'],
      assertMissingModProviders: false,
    });
    const written = fs.readFileSync(path.join(manifestDir, 'AndroidManifest.xml'), 'utf8');
    expect(written).toContain('android:name="android.permission.USE_EXACT_ALARM"');
    expect(written).toMatch(/android:name="android.permission.SCHEDULE_EXACT_ALARM" android:maxSdkVersion="32"/);
    expect(written).toContain('android:name="expo.modules.alarmkit.AlarmActivity"');
    expect(written).toContain('android:name="expo.modules.alarmkit.BootReceiver"');
  });
});
