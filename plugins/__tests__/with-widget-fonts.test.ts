/**
 * @jest-environment node
 */
import appJson from '../../app.json';

const xcode: { project: (path: string) => XcodeProject } = require('xcode');
const plugin: {
  addAppFonts: (plist: Record<string, unknown>, fonts: string[]) => Record<string, unknown>;
  addFontResources: (project: XcodeProject, projectRoot: string, fonts: string[]) => XcodeProject;
} = require('../with-widget-fonts');

type XcodeProject = {
  hash: { project: { objects: Record<string, Record<string, any>> } };
  pbxBuildFileSection: () => Record<string, { fileRef: string }>;
};

const FONTS = [
  './node_modules/@expo-google-fonts/manrope/400Regular/Manrope_400Regular.ttf',
  './node_modules/@expo-google-fonts/manrope/700Bold/Manrope_700Bold.ttf',
];

/** The parts of a prebuilt project these plugins touch: the app and widget targets, and expo-font's file reference. */
const sampleProject = (withWidgetTarget = true): XcodeProject => {
  const project = xcode.project('unused.pbxproj');
  project.hash = {
    project: {
      objects: {
        PBXNativeTarget: {
          APP: { isa: 'PBXNativeTarget', name: 'Admoneo', buildPhases: [] },
          APP_comment: 'Admoneo',
          ...(withWidgetTarget
            ? { WIDGET: { isa: 'PBXNativeTarget', name: 'ExpoWidgetsTarget', buildPhases: [] }, WIDGET_comment: 'ExpoWidgetsTarget' }
            : {}),
        },
        PBXGroup: { GROUP: { isa: 'PBXGroup', name: 'ExpoWidgetsTarget', path: 'ExpoWidgetsTarget', children: [] } },
        PBXFileReference: {
          FONT400: {
            isa: 'PBXFileReference',
            name: 'Manrope_400Regular.ttf',
            path: '"../node_modules/@expo-google-fonts/manrope/400Regular/Manrope_400Regular.ttf"',
          },
          FONT400_comment: 'Manrope_400Regular.ttf',
        },
        PBXBuildFile: {},
      },
    },
  };
  return project;
};

const resources = (project: XcodeProject) => {
  const phases = Object.entries(project.hash.project.objects.PBXResourcesBuildPhase ?? {}).filter(
    ([key]) => !key.endsWith('_comment'),
  );
  expect(phases).toHaveLength(1);
  const files = project.pbxBuildFileSection();
  const refs = project.hash.project.objects.PBXFileReference;
  return (phases[0][1].files as { value: string }[]).map(({ value }) => refs[files[value].fileRef]);
};

describe('with-widget-fonts', () => {
  it('lists the fonts under UIAppFonts once, keeping what is there', () => {
    const once = plugin.addAppFonts({ NSExtension: {}, UIAppFonts: ['Other.ttf'] }, FONTS);
    expect(once.UIAppFonts).toEqual(['Other.ttf', 'Manrope_400Regular.ttf', 'Manrope_700Bold.ttf']);
    expect(plugin.addAppFonts(once, FONTS).UIAppFonts).toEqual(once.UIAppFonts);
    expect(once.NSExtension).toEqual({});
  });

  it('copies the font files into the widget extension, reusing expo-font’s file references', () => {
    const project = plugin.addFontResources(sampleProject(), '/app', FONTS);
    const files = resources(project);
    expect(files.map((f) => f.name.replace(/"/g, ''))).toEqual(['Manrope_400Regular.ttf', 'Manrope_700Bold.ttf']);
    // Reused: no second reference to the same file.
    expect(files[0]).toBe(project.hash.project.objects.PBXFileReference.FONT400);
    // Added: relative to ios/ExpoWidgetsTarget.
    expect(files[1].path).toBe('"../../node_modules/@expo-google-fonts/manrope/700Bold/Manrope_700Bold.ttf"');
    // Idempotent.
    expect(resources(plugin.addFontResources(project, '/app', FONTS))).toHaveLength(2);
  });

  it('fails the prebuild with advice when expo-widgets has not added its target yet', () => {
    expect(() => plugin.addFontResources(sampleProject(false), '/app', FONTS)).toThrow(/before "expo-widgets"/);
  });

  it('is listed before expo-font and expo-widgets in app.json, with every font the app embeds', () => {
    const names = appJson.expo.plugins.map((p) => (Array.isArray(p) ? p[0] : p));
    const at = names.indexOf('./plugins/with-widget-fonts.js');
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThan(names.indexOf('expo-font'));
    expect(at).toBeLessThan(names.indexOf('expo-widgets'));
    const options = (name: string) =>
      (appJson.expo.plugins.find((p) => Array.isArray(p) && p[0] === name) as [string, { fonts: string[] }])[1];
    expect(options('./plugins/with-widget-fonts.js').fonts).toEqual(options('expo-font').fonts);
  });
});
