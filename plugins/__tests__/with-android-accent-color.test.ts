/**
 * @jest-environment node
 */
import type { ExpoConfig } from 'expo/config';

import appJson from '../../app.json';
import { palette } from '../../src/theme/palette';

type ColorItem = { $: { name: string }; _: string };
type Colors = { resources: { color?: ColorItem[] } };
type StyleItem = { $: { name: string }; _: string };
type Style = { $: { name: string; parent: string }; item: StyleItem[] };
type Styles = { resources: { style?: Style[] } };

const plugin: {
  (config: ExpoConfig, options: { light: string; dark: string }): ExpoConfig;
  setAccentColor: (colors: Colors, value: string) => Colors;
  setAccentStyle: (styles: Styles) => Styles;
  COLOR_NAME: string;
} = require('../with-android-accent-color');

const PLUGIN_PATH = './plugins/with-android-accent-color.js';

/** The prebuild AppTheme (android/app/src/main/res/values/styles.xml). */
function sampleStyles(): Styles {
  return {
    resources: {
      style: [
        {
          $: { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' },
          item: [
            { $: { name: 'android:editTextBackground' }, _: '@drawable/rn_edit_text_material' },
            { $: { name: 'colorPrimary' }, _: '@color/colorPrimary' },
          ],
        },
        { $: { name: 'Theme.App.SplashScreen', parent: 'Theme.SplashScreen' }, item: [] },
      ],
    },
  };
}

const colorOf = (c: Colors, name: string) => c.resources.color?.find((i) => i.$.name === name)?._;
const appTheme = (s: Styles) => s.resources.style!.find((st) => st.$.name === 'AppTheme')!;
const itemOf = (s: Styles, name: string) => appTheme(s).item.find((i) => i.$.name === name)?._;

describe('with-android-accent-color', () => {
  it('writes the accent colour resource, replacing an old value', () => {
    const once = plugin.setAccentColor({ resources: {} }, '#8E5BB8');
    expect(colorOf(once, plugin.COLOR_NAME)).toBe('#8E5BB8');
    const again = plugin.setAccentColor(once, '#B4AEF5');
    expect(again.resources.color!.filter((i) => i.$.name === plugin.COLOR_NAME)).toHaveLength(1);
    expect(colorOf(again, plugin.COLOR_NAME)).toBe('#B4AEF5');
  });

  it('points AppTheme colorAccent at the resource (date/time pickers and alert dialogs use it)', () => {
    const out = plugin.setAccentStyle(sampleStyles());
    expect(itemOf(out, 'colorAccent')).toBe(`@color/${plugin.COLOR_NAME}`);
    // The rest of AppTheme and the splash theme are untouched.
    expect(itemOf(out, 'colorPrimary')).toBe('@color/colorPrimary');
    expect(out.resources.style!.find((s) => s.$.name === 'Theme.App.SplashScreen')!.item).toEqual([]);
    // Idempotent.
    expect(appTheme(plugin.setAccentStyle(out)).item.filter((i) => i.$.name === 'colorAccent')).toHaveLength(1);
  });

  it('registers colors, colors-night and styles mods', () => {
    const config = plugin({ name: 'test', slug: 'test' }, { light: '#111111', dark: '#222222' });
    const android = (config as { mods?: { android?: Record<string, unknown> } }).mods?.android ?? {};
    expect(typeof android.colors).toBe('function');
    expect(typeof android.colorsNight).toBe('function');
    expect(typeof android.styles).toBe('function');
  });

  it('rejects a missing colour', () => {
    expect(() => plugin({ name: 'test', slug: 'test' }, { light: '', dark: '#222222' })).toThrow(/light/);
  });

  it('is registered in app.json with the periwinkle tint, light and dark (no default teal)', () => {
    const entry = appJson.expo.plugins.find((p) => Array.isArray(p) && p[0] === PLUGIN_PATH) as
      | [string, { light: string; dark: string }]
      | undefined;
    expect(entry).toBeDefined();
    expect(entry![1]).toEqual({ light: palette.tint.light, dark: palette.tint.dark });
  });
});
