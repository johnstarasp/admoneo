import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { inflateSync } from 'zlib';

import appJson from '../../app.json';
import { brand, getColors } from '@/theme';

const root = join(__dirname, '..', '..');
type PluginEntry = string | [string, Record<string, unknown>];
const plugins = appJson.expo.plugins as PluginEntry[];
const pluginOptions = (name: string) => {
  const entry = plugins.find((p) => Array.isArray(p) && p[0] === name);
  if (!Array.isArray(entry)) throw new Error(`${name} has no options in app.json`);
  return entry[1] as Record<string, unknown>;
};
const lightBg = getColors('light', { platform: 'ios', highContrast: false, palette: 'periwinkle' }).background;
const darkBg = getColors('dark', { platform: 'ios', highContrast: false, palette: 'periwinkle' }).background;

describe('app.json brand config', () => {
  it('sets the Android notification small icon and accent colour', () => {
    const opts = pluginOptions('expo-notifications');
    expect(opts.icon).toBe('./assets/images/notification-icon.png');
    expect(opts.color).toBe(brand.check);
    expect(existsSync(join(root, opts.icon as string))).toBe(true);
  });

  it('shows no logo on the native splash, only the launch background in light and dark', () => {
    const opts = pluginOptions('expo-splash-screen') as {
      backgroundColor: string;
      image: string;
      dark: { backgroundColor: string; image: string };
    };
    expect(opts.backgroundColor).toBe(lightBg);
    expect(opts.dark.backgroundColor).toBe(darkBg);
    // The launch animation overlay uses the same colours, so the hand-off is invisible.
    expect(brand.launchBackground).toEqual({ light: lightBg, dark: darkBg });
    // A fully transparent 1x1 image (not none): Android 12+ would otherwise show the launcher icon.
    expect(opts.image).toBe('./assets/images/splash-blank.png');
    expect(opts.dark.image).toBe(opts.image);
    const png = readFileSync(join(root, opts.image));
    expect(png.readUInt32BE(16)).toBe(1); // IHDR width
    expect(png.readUInt32BE(20)).toBe(1); // IHDR height
    expect(png[25]).toBe(6); // colour type RGBA
    const idat = png.indexOf('IDAT');
    const pixel = inflateSync(png.subarray(idat + 4, idat + 4 + png.readUInt32BE(idat - 4)));
    expect([...pixel]).toEqual([0, 0, 0, 0, 0]); // filter byte + one fully transparent pixel
  });

  it('uses the brand gradient midpoint as the adaptive icon background and ships every icon file', () => {
    const adaptive = appJson.expo.android.adaptiveIcon;
    expect(adaptive.backgroundColor).toBe(brand.gradientMid);
    for (const file of [
      appJson.expo.icon,
      adaptive.foregroundImage,
      adaptive.backgroundImage,
      adaptive.monochromeImage,
      join(appJson.expo.ios.icon, 'icon.json'),
    ]) {
      expect(existsSync(join(root, file))).toBe(true);
    }
  });
});
