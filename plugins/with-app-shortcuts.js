// Android: "New reminder" and "New note" when the app icon is long-pressed (static app shortcuts). Each opens the
// app's own link (expo-router routes reminderapp://reminder/new and reminderapp://note/new). English labels here,
// Greek ones in app.json `locales.el.android` (written to values-b+el/strings.xml by prebuild).
const { AndroidConfig, withAndroidManifest, withDangerousMod, withStringsXml } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const STRINGS = { shortcut_new_reminder: 'New reminder', shortcut_new_note: 'New note' };

const SHORTCUTS = [
  { id: 'new_reminder', label: 'shortcut_new_reminder', icon: 'ic_shortcut_reminder', url: 'reminderapp://reminder/new' },
  { id: 'new_note', label: 'shortcut_new_note', icon: 'ic_shortcut_note', url: 'reminderapp://note/new' },
];

/** res/xml/shortcuts.xml for the app's package. */
function shortcutsXml(pkg) {
  const items = SHORTCUTS.map(
    (s) => `  <shortcut
    android:shortcutId="${s.id}"
    android:enabled="true"
    android:icon="@drawable/${s.icon}"
    android:shortcutShortLabel="@string/${s.label}"
    android:shortcutLongLabel="@string/${s.label}">
    <intent
      android:action="android.intent.action.VIEW"
      android:data="${s.url}"
      android:targetPackage="${pkg}"
      android:targetClass="${pkg}.MainActivity" />
  </shortcut>`,
  ).join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>\n<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">\n${items}\n</shortcuts>\n`;
}

// Icons: the brand's ink glyph on a cream circle (Material shortcut icon: 48dp, 44dp circle).
const circle = '<path android:fillColor="#F4EEDF" android:pathData="M24,2a22,22 0,1 1,0 44a22,22 0,1 1,0 -44z" />';
const ICONS = {
  ic_shortcut_reminder: `${circle}
  <path android:fillColor="#1F1B2D" android:pathData="M22.5,15h3v7.5h7.5v3h-7.5v7.5h-3v-7.5h-7.5v-3h7.5z" />`,
  ic_shortcut_note: `${circle}
  <path android:fillColor="#1F1B2D" android:pathData="M16,14h16a2,2 0,0 1,2 2v16a2,2 0,0 1,-2 2h-16a2,2 0,0 1,-2 -2v-16a2,2 0,0 1,2 -2zM17,17v14h14v-14zM19,20h10v2h-10zM19,24h10v2h-10zM19,28h6v2h-6z" />`,
};

const vector = (body) =>
  `<?xml version="1.0" encoding="utf-8"?>\n<vector xmlns:android="http://schemas.android.com/apk/res/android"\n  android:width="48dp" android:height="48dp" android:viewportWidth="48" android:viewportHeight="48">\n  ${body}\n</vector>\n`;

/** The main activity's `android.app.shortcuts` meta-data (added once). */
function addShortcutsMetaData(manifest) {
  const main = manifest.manifest.application[0].activity.find((a) => a.$['android:name'] === '.MainActivity');
  if (!main) throw new Error('with-app-shortcuts: .MainActivity not found.');
  const items = main['meta-data'] ?? [];
  if (!items.some((m) => m.$['android:name'] === 'android.app.shortcuts')) {
    items.push({ $: { 'android:name': 'android.app.shortcuts', 'android:resource': '@xml/shortcuts' } });
  }
  main['meta-data'] = items;
  return manifest;
}

const withAppShortcuts = (config) => {
  config = withStringsXml(config, (cfg) => {
    for (const [name, value] of Object.entries(STRINGS)) {
      cfg.modResults = AndroidConfig.Strings.setStringItem([{ $: { name }, _: value }], cfg.modResults);
    }
    return cfg;
  });
  config = withAndroidManifest(config, (cfg) => {
    cfg.modResults = addShortcutsMetaData(cfg.modResults);
    return cfg;
  });
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const res = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      fs.mkdirSync(path.join(res, 'xml'), { recursive: true });
      fs.writeFileSync(path.join(res, 'xml', 'shortcuts.xml'), shortcutsXml(cfg.android.package));
      fs.mkdirSync(path.join(res, 'drawable'), { recursive: true });
      for (const [name, body] of Object.entries(ICONS)) {
        fs.writeFileSync(path.join(res, 'drawable', `${name}.xml`), vector(body));
      }
      return cfg;
    },
  ]);
};

module.exports = withAppShortcuts;
module.exports.shortcutsXml = shortcutsXml;
module.exports.addShortcutsMetaData = addShortcutsMetaData;
module.exports.STRINGS = STRINGS;
