import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

import appJson from '../../app.json';
import { LAUNCH_TILE_SIZE } from '@/components/launch/geometry';
import { brand, getColors } from '@/theme';

const root = join(__dirname, '..', '..');
type PluginEntry = string | [string, Record<string, unknown>];
const plugins = appJson.expo.plugins as PluginEntry[];
const pluginOptions = (name: string) => {
  const entry = plugins.find((p) => Array.isArray(p) && p[0] === name);
  if (!Array.isArray(entry)) throw new Error(`${name} has no options in app.json`);
  return entry[1] as Record<string, unknown>;
};
const lightBg = getColors('light', { platform: 'ios', highContrast: false }).background;
const darkBg = getColors('dark', { platform: 'ios', highContrast: false }).background;

describe('app.json brand config', () => {
  it('sets the Android notification small icon and accent colour', () => {
    const opts = pluginOptions('expo-notifications');
    expect(opts.icon).toBe('./assets/images/notification-icon.png');
    expect(opts.color).toBe(brand.check);
    expect(existsSync(join(root, opts.icon as string))).toBe(true);
  });

  it('matches the splash background to the theme background in light and dark', () => {
    const opts = pluginOptions('expo-splash-screen') as {
      backgroundColor: string;
      image: string;
      imageWidth: number;
      dark: { backgroundColor: string; image: string };
    };
    expect(opts.backgroundColor).toBe(lightBg);
    expect(opts.dark.backgroundColor).toBe(darkBg);
    // The launch animation's first frame redraws the splash: same colours, same tile size.
    expect(opts.backgroundColor).toBe(brand.splashBackground.light);
    expect(opts.dark.backgroundColor).toBe(brand.splashBackground.dark);
    expect(opts.imageWidth).toBe(LAUNCH_TILE_SIZE);
    expect(opts.image).toBe('./assets/images/splash-icon.png');
    expect(opts.dark.image).toBe('./assets/images/splash-icon-dark.png');
    expect(existsSync(join(root, opts.image))).toBe(true);
    expect(existsSync(join(root, opts.dark.image))).toBe(true);
  });

  it('uses the cream icon background on Android and ships every icon file', () => {
    const adaptive = appJson.expo.android.adaptiveIcon;
    expect(adaptive.backgroundColor).toBe(brand.cream);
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

  it('gives the iOS icon a dark background and a layer for each appearance, and ships every layer image', () => {
    const icon = JSON.parse(readFileSync(join(root, appJson.expo.ios.icon, 'icon.json'), 'utf8')) as {
      'fill-specializations': { appearance?: string }[];
      groups: { layers: { 'image-name': string; 'hidden-specializations': { appearance: string; value: boolean }[] }[] }[];
    };
    expect(icon['fill-specializations'].map((f) => f.appearance)).toContain('dark');
    const layers = icon.groups[0].layers;
    for (const appearance of ['dark', 'tinted']) {
      const shown = layers.filter((l) => l['hidden-specializations'].some((h) => h.appearance === appearance && !h.value));
      expect(shown).toHaveLength(1);
    }
    for (const l of layers) {
      expect(existsSync(join(root, appJson.expo.ios.icon, 'Assets', l['image-name']))).toBe(true);
    }
  });
});

describe('app.json sign-in config', () => {
  it('enables Sign in with Apple on iOS', () => {
    expect((appJson.expo.ios as { usesAppleSignIn?: boolean }).usesAppleSignIn).toBe(true);
    expect(plugins).toContain('expo-apple-authentication');
  });

  it('registers the Google sign-in URL scheme from GoogleService-Info.plist', () => {
    const plist = readFileSync(join(root, 'GoogleService-Info.plist'), 'utf8');
    const reversed = /<key>REVERSED_CLIENT_ID<\/key>\s*<string>([^<]+)<\/string>/.exec(plist)?.[1];
    expect(reversed).toMatch(/^com\.googleusercontent\.apps\./);
    expect(pluginOptions('@react-native-google-signin/google-signin')).toEqual({ iosUrlScheme: reversed });
  });
});

describe('eas.json build profiles', () => {
  const eas = JSON.parse(readFileSync(join(root, 'eas.json'), 'utf8'));

  it('reads version and build numbers from app.json', () => {
    const app = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo;
    expect(eas.cli.appVersionSource).toBe('local');
    expect(app.ios.buildNumber).toMatch(/^[1-9]\d*$/);
    expect(Number.isInteger(app.android.versionCode) && app.android.versionCode >= 1).toBe(true);
  });

  it('defines development, simulator, preview and production profiles', () => {
    expect(eas.build.development).toMatchObject({ developmentClient: true, distribution: 'internal' });
    expect(eas.build['development-simulator'].ios.simulator).toBe(true);
    expect(eas.build.preview).toMatchObject({ distribution: 'internal', android: { buildType: 'apk' } });
  });

  it('leaves build numbers to app.json and ships an app bundle', () => {
    expect(eas.build.production.autoIncrement).toBeUndefined();
    expect(eas.build.production.android.buildType).toBe('app-bundle');
  });

  it('keeps submit config free of secrets and personal ids', () => {
    const text = JSON.stringify(eas.submit);
    expect(text).not.toMatch(/serviceAccountKeyPath|"appleId"|appleTeamId/);
  });

  it('submits iOS to the App Store Connect app by its public id (also in the store URL)', () => {
    expect(eas.submit.production.ios.ascAppId).toMatch(/^\d+$/);
  });
});

describe('app.json widgets config', () => {
  const opts = pluginOptions('expo-widgets') as {
    enablePushNotifications?: boolean;
    bundleIdentifier: string;
    groupIdentifier: string;
    widgets: { name: string; ios: { supportedFamilies: string[] }; android: null }[];
  };

  it('declares the Next reminders widget under the name the app registers, in every size we design', () => {
    const { NEXT_REMINDERS_WIDGET } = jest.requireActual<typeof import('@/widgets/constants')>('@/widgets/constants');
    expect(opts.widgets.map((w) => w.name)).toEqual([NEXT_REMINDERS_WIDGET]);
    expect(opts.widgets[0].ios.supportedFamilies.sort()).toEqual(
      ['accessoryCircular', 'accessoryInline', 'accessoryRectangular', 'systemMedium', 'systemSmall'].sort(),
    );
  });

  it('adds its extension code after expo-widgets creates the target (plugins listed earlier run later)', () => {
    const names = plugins.map((p) => (Array.isArray(p) ? p[0] : p));
    for (const plugin of ['./plugins/with-widget-done.js', './plugins/with-widget-fonts.js']) {
      expect(names.indexOf(plugin)).toBeGreaterThanOrEqual(0);
      expect(names.indexOf(plugin)).toBeLessThan(names.indexOf('expo-widgets'));
    }
  });

  it('uses no push (Live Activities run locally) and the App Group group.<bundle id>, iOS only', () => {
    expect(opts.enablePushNotifications).toBeUndefined();
    expect(opts.groupIdentifier).toBe(`group.${appJson.expo.ios.bundleIdentifier}`);
    expect(opts.bundleIdentifier).toBe(`${appJson.expo.ios.bundleIdentifier}.ExpoWidgetsTarget`);
    expect(opts.widgets[0].android).toBeNull();
  });
});

describe('app.json native locales (widget gallery name and description)', () => {
  const opts = pluginOptions('expo-widgets') as { widgets: { displayName: string; description: string }[] };
  // Inline objects, not JSON file paths: the alarm-kit plugin merges its Greek usage string into `locales.el`, which it
  // cannot do for a file path. English needs no table: the keys are app.json's English text.
  const locales = (appJson.expo as { locales?: Record<string, { ios: Record<string, Record<string, string>> }> })
    .locales;

  it('translates the initial (gallery) All clear strings into the app’s own Greek', () => {
    const { INITIAL_WIDGET_PROPS } = jest.requireActual<typeof import('@/widgets/constants')>('@/widgets/constants');
    const el = jest.requireActual<typeof import('@/i18n/locales/el.json')>('@/i18n/locales/el.json');
    const table = locales?.el.ios['Localizable.strings'] ?? {};
    expect(INITIAL_WIDGET_PROPS.localize).toBe(true);
    expect(table[INITIAL_WIDGET_PROPS.allClear]).toBe(el.home.emptyTitle);
    expect(table[INITIAL_WIDGET_PROPS.nothingLeftToday]).toBe(el.widget.nothingLeftToday);
    expect(table[INITIAL_WIDGET_PROPS.todayShort]).toBe(el.widget.todayShort);
  });

  it('builds the widget’s initial layout from a file that registers it (expo-widgets patched to bundle it)', () => {
    const widget = (pluginOptions('expo-widgets') as { widgets: { ios: { initialLayout: string } }[] }).widgets[0];
    expect(readFileSync(join(root, widget.ios.initialLayout), 'utf8')).toMatch(/registerNextRemindersWidget\(\);/);
    // patches/expo-widgets+*.patch, applied by `postinstall`: without it the Xcode build fails ("__d is not defined").
    const registryConfig = readFileSync(join(root, 'node_modules/expo-widgets/layout-registry.metro.config.js'), 'utf8');
    expect(registryConfig).toContain("moduleName.startsWith('metro:')");
  });

  it('translates every widget gallery string into Greek', () => {
    const table = locales?.el.ios['Localizable.strings'] ?? {};
    for (const widget of opts.widgets) {
      for (const key of [widget.displayName, widget.description]) {
        expect(table[key]).toEqual(expect.any(String));
        expect(table[key]).not.toBe(key);
      }
    }
  });
});
