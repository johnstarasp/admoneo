/**
 * @jest-environment node
 */
import fs from 'fs';
import path from 'path';

const xcode: { project: (path: string) => XcodeProject } = require('xcode');
const plugin: {
  addWidgetDoneSources: (project: XcodeProject, projectRoot: string) => XcodeProject;
  SOURCES: string[];
} = require('../with-widget-done');

type XcodeProject = {
  hash: { project: { objects: Record<string, Record<string, any>> } };
  pbxBuildFileSection: () => Record<string, { fileRef: string }>;
};

const root = path.join(__dirname, '..', '..');

const sampleProject = (withWidgetTarget = true): XcodeProject => {
  const project = xcode.project('unused.pbxproj');
  const config = (name: string) => ({ isa: 'XCBuildConfiguration', name, buildSettings: { PRODUCT_NAME: 'x' } });
  project.hash = {
    project: {
      objects: {
        PBXNativeTarget: withWidgetTarget
          ? {
              WIDGET: { isa: 'PBXNativeTarget', name: 'ExpoWidgetsTarget', buildPhases: [], buildConfigurationList: 'LIST' },
              WIDGET_comment: 'ExpoWidgetsTarget',
            }
          : {},
        XCConfigurationList: {
          LIST: { isa: 'XCConfigurationList', buildConfigurations: [{ value: 'DEBUG' }, { value: 'RELEASE' }] },
        },
        XCBuildConfiguration: { DEBUG: config('Debug'), RELEASE: config('Release') },
        PBXGroup: { GROUP: { isa: 'PBXGroup', name: 'ExpoWidgetsTarget', path: 'ExpoWidgetsTarget', children: [] } },
        PBXFileReference: {},
        PBXBuildFile: {},
      },
    },
  };
  return project;
};

const sources = (project: XcodeProject) => {
  const phases = Object.entries(project.hash.project.objects.PBXSourcesBuildPhase ?? {}).filter(
    ([key]) => !key.endsWith('_comment'),
  );
  expect(phases).toHaveLength(1);
  const files = project.pbxBuildFileSection();
  return (phases[0][1].files as { value: string }[]).map(
    ({ value }) => project.hash.project.objects.PBXFileReference[files[value].fileRef].path,
  );
};

describe('with-widget-done', () => {
  it('compiles the alarm-kit module’s widget-done files into the widget extension, once', () => {
    const project = plugin.addWidgetDoneSources(sampleProject(), '/app');
    const expected = plugin.SOURCES.map((file) => `"../../${file}"`);
    expect(sources(project)).toEqual(expected);
    expect(sources(plugin.addWidgetDoneSources(project, '/app'))).toEqual(expected);
  });

  it('fails the prebuild with advice when expo-widgets has not added its target yet', () => {
    expect(() => plugin.addWidgetDoneSources(sampleProject(false), '/app')).toThrow(/before "expo-widgets"/);
  });

  it('lists files that exist, and the module’s pod compiles the same ones (one copy of the code)', () => {
    for (const file of plugin.SOURCES) expect(fs.existsSync(path.join(root, file))).toBe(true);
    const podspec = fs.readFileSync(path.join(root, 'modules/alarm-kit/ios/ExpoAlarmKit.podspec'), 'utf8');
    expect(podspec).toContain('s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"');
  });
});
