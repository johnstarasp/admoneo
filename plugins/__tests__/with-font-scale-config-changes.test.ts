/**
 * @jest-environment node
 */
import type { ExpoConfig } from 'expo/config';
import os from 'os';

import appJson from '../../app.json';

const plugin: {
  (config: ExpoConfig): ExpoConfig;
  addFontScaleConfigChanges: (manifest: Manifest) => Manifest;
  REQUIRED_CONFIG_CHANGES: string[];
} = require('../with-font-scale-config-changes');

type Activity = { $: Record<string, string | undefined> };
type Manifest = { manifest: { $: Record<string, string>; application?: { $: Record<string, string>; activity?: Activity[] }[] } };

/** The prebuild default MainActivity, as in the current generated android/app/src/main/AndroidManifest.xml. */
const PREBUILD_CONFIG_CHANGES =
  'keyboard|keyboardHidden|orientation|screenSize|screenLayout|uiMode|smallestScreenSize|assetsPaths|locale|layoutDirection';

function sampleManifest(configChanges: string | undefined): Manifest {
  return {
    manifest: {
      $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
      application: [
        {
          $: { 'android:name': '.MainApplication' },
          activity: [
            { $: { 'android:name': '.MainActivity', 'android:configChanges': configChanges } },
            { $: { 'android:name': 'expo.modules.alarmkit.AlarmActivity', 'android:configChanges': 'orientation' } },
          ],
        },
      ],
    },
  };
}

const configChangesOf = (m: Manifest, name = '.MainActivity') =>
  m.manifest.application![0].activity!.find((a) => a.$['android:name'] === name)!.$['android:configChanges'];

describe('with-font-scale-config-changes', () => {
  it('adds fontScale and density to MainActivity, keeping the prebuild values', () => {
    const out = plugin.addFontScaleConfigChanges(sampleManifest(PREBUILD_CONFIG_CHANGES));
    expect(configChangesOf(out)).toBe(`${PREBUILD_CONFIG_CHANGES}|fontScale|density`);
  });

  it('never duplicates a value already there', () => {
    const once = plugin.addFontScaleConfigChanges(sampleManifest('keyboard|fontScale'));
    expect(configChangesOf(once)).toBe('keyboard|fontScale|density');
    const twice = plugin.addFontScaleConfigChanges(once);
    expect(configChangesOf(twice)).toBe('keyboard|fontScale|density');
  });

  it('sets the attribute when MainActivity has none', () => {
    const out = plugin.addFontScaleConfigChanges(sampleManifest(undefined));
    expect(configChangesOf(out)).toBe('fontScale|density');
  });

  it('leaves other activities alone', () => {
    const out = plugin.addFontScaleConfigChanges(sampleManifest(PREBUILD_CONFIG_CHANGES));
    expect(configChangesOf(out, 'expo.modules.alarmkit.AlarmActivity')).toBe('orientation');
  });

  it('runs as an Android manifest mod', async () => {
    const config = plugin({ name: 'test', slug: 'test' });
    // The mod chain withAndroidManifest registered, fed the sample manifest instead of one read from disk.
    type Mod = (c: unknown) => Promise<{ modResults: Manifest }>;
    const { mods } = config as { mods?: { android?: { manifest?: unknown } } };
    const mod = mods?.android?.manifest as Mod;
    expect(typeof mod).toBe('function');
    const result = await mod({
      ...config,
      modResults: sampleManifest(PREBUILD_CONFIG_CHANGES),
      modRequest: { projectRoot: os.tmpdir(), platformProjectRoot: os.tmpdir(), platform: 'android', introspect: true },
    });
    expect(configChangesOf(result.modResults)).toBe(`${PREBUILD_CONFIG_CHANGES}|fontScale|density`);
  });

  it('is registered in app.json', () => {
    expect(appJson.expo.plugins).toContain('./plugins/with-font-scale-config-changes.js');
  });
});
