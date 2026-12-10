/**
 * @jest-environment node
 */
import fs from 'fs';
import path from 'path';

/**
 * The widget Done hook (ios/WidgetDone) relies on expo-widgets internals it cannot import: the name of the
 * notification its button intent posts and the key it stores a widget's timeline under. These pin them against the
 * installed expo-widgets, so an upgrade that changes one fails here instead of silently leaving a reminder alerting
 * after Done.
 */
const root = path.join(__dirname, '..', '..', '..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
const hook = read('modules/alarm-kit/ios/WidgetDone/WidgetDoneHook.swift');
const expoWidgets = (file: string) => read(path.join('node_modules/expo-widgets/ios', file));

describe('widget Done hook ↔ expo-widgets', () => {
  it('observes the notification expo-widgets posts for a widget button, with its source and target', () => {
    expect(expoWidgets('WidgetsModule.swift')).toContain('let onUserInteraction = "onExpoWidgetsUserInteraction"');
    expect(hook).toContain('Notification.Name("onExpoWidgetsUserInteraction")');
    const intent = expoWidgets('Widgets/AppIntent.swift');
    expect(intent).toMatch(/sendNotification\(type: \.userEvent, data: \[\s*"source": source as Any,\s*"target": target as Any/);
    expect(expoWidgets('WidgetsEvents.swift')).toContain('let userInfo = ["eventData": eventData]');
  });

  it('rewrites the timeline under the key expo-widgets reads it from', () => {
    expect(expoWidgets('WidgetObject.swift')).toContain('forKey: "__expo_widgets_\\(name)_timeline"');
    expect(hook).toContain('"__expo_widgets_\\(widget)_timeline"');
  });

  it('reads the App Group id expo-widgets writes into both Info.plists', () => {
    expect(read('node_modules/expo-widgets/plugin/src/ios/withAppInfoPlist.ts')).toContain('ExpoWidgetsAppGroupIdentifier');
    expect(read('modules/alarm-kit/ios/WidgetDone/WidgetDoneQueue.swift')).toContain('"ExpoWidgetsAppGroupIdentifier"');
  });
});
