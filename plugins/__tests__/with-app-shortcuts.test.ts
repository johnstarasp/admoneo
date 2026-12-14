/**
 * @jest-environment node
 */
import appJson from '../../app.json';

type MetaData = { $: Record<string, string> };
type Manifest = {
  manifest: { application: { activity: { $: Record<string, string>; 'meta-data'?: MetaData[] }[] }[] };
};

const plugin: {
  shortcutsXml: (pkg: string) => string;
  addShortcutsMetaData: (manifest: Manifest) => Manifest;
  STRINGS: Record<string, string>;
} = require('../with-app-shortcuts');

const manifest = (): Manifest => ({
  manifest: {
    application: [
      {
        activity: [
          { $: { 'android:name': '.SomethingElse' } },
          { $: { 'android:name': '.MainActivity' }, 'meta-data': [] },
        ],
      },
    ],
  },
});

describe('with-app-shortcuts', () => {
  it('declares New reminder and New note, opening the app’s own links', () => {
    const xml = plugin.shortcutsXml('com.example.app');
    expect(xml).toContain('android:shortcutId="new_reminder"');
    expect(xml).toContain('android:data="reminderapp://reminder/new"');
    expect(xml).toContain('android:shortcutId="new_note"');
    expect(xml).toContain('android:data="reminderapp://note/new"');
    expect(xml).toContain('android:targetPackage="com.example.app"');
    expect(xml).toContain('android:targetClass="com.example.app.MainActivity"');
    expect(xml.match(/android.intent.action.VIEW/g)).toHaveLength(2);
    expect(xml).toContain('android:shortcutShortLabel="@string/shortcut_new_reminder"');
  });

  it('points the main activity at the shortcuts, once', () => {
    const once = plugin.addShortcutsMetaData(manifest());
    const twice = plugin.addShortcutsMetaData(once);
    const main = twice.manifest.application[0].activity[1];
    expect(main['meta-data']).toEqual([
      { $: { 'android:name': 'android.app.shortcuts', 'android:resource': '@xml/shortcuts' } },
    ]);
    expect(twice.manifest.application[0].activity[0]['meta-data']).toBeUndefined();
  });

  it('has English labels and Greek ones in app.json locales', () => {
    expect(plugin.STRINGS).toEqual({ shortcut_new_reminder: 'New reminder', shortcut_new_note: 'New note' });
    const el = (appJson.expo.locales.el as { android?: Record<string, string> }).android;
    expect(el).toEqual({ shortcut_new_reminder: 'Νέα υπενθύμιση', shortcut_new_note: 'Νέα σημείωση' });
    expect(appJson.expo.plugins).toContain('./plugins/with-app-shortcuts.js');
  });
});
