/**
 * @jest-environment node
 */
import fs from 'fs';
import path from 'path';

import appJson from '../../app.json';

const xcode: { project: (path: string) => XcodeProject } = require('xcode');
const plugin: {
  addPrebuiltDsymsPhase: (project: XcodeProject) => XcodeProject;
  PHASE_NAME: string;
  SCRIPT: string;
} = require('../with-prebuilt-dsyms');

type XcodeProject = {
  hash: { project: { objects: Record<string, Record<string, any>> } };
};

const sampleProject = (withApp = true): XcodeProject => {
  const project = xcode.project('unused.pbxproj');
  const target = (name: string, productType: string) => ({
    isa: 'PBXNativeTarget',
    name,
    productType: `"${productType}"`,
    buildPhases: [],
  });
  project.hash = {
    project: {
      objects: {
        PBXNativeTarget: {
          ...(withApp ? { APP: target('Admoneo', 'com.apple.product-type.application'), APP_comment: 'Admoneo' } : {}),
          WIDGET: target('ExpoWidgetsTarget', 'com.apple.product-type.app-extension'),
          WIDGET_comment: 'ExpoWidgetsTarget',
        },
      },
    },
  };
  return project;
};

const scriptPhases = (project: XcodeProject, targetKey: string) => {
  const scripts = project.hash.project.objects.PBXShellScriptBuildPhase ?? {};
  const target = project.hash.project.objects.PBXNativeTarget[targetKey];
  return (target.buildPhases as { value: string }[]).map(({ value }) => scripts[value]).filter(Boolean);
};

describe('with-prebuilt-dsyms', () => {
  it('adds one archive-only Run Script phase to the app target, running the copy script', () => {
    const project = plugin.addPrebuiltDsymsPhase(sampleProject());
    const phases = scriptPhases(project, 'APP');
    expect(phases).toHaveLength(1);
    expect(phases[0]).toMatchObject({
      name: `"${plugin.PHASE_NAME}"`,
      shellPath: '/bin/sh',
      shellScript: '"/bin/bash \\"${PROJECT_DIR}/../plugins/copy-prebuilt-dsyms.sh\\"\\n"',
      buildActionMask: 8,
      runOnlyForDeploymentPostprocessing: 1,
      alwaysOutOfDate: 1,
    });
  });

  it('is idempotent and leaves the widget extension alone', () => {
    const project = plugin.addPrebuiltDsymsPhase(plugin.addPrebuiltDsymsPhase(sampleProject()));
    expect(scriptPhases(project, 'APP')).toHaveLength(1);
    expect(scriptPhases(project, 'WIDGET')).toHaveLength(0);
  });

  it('fails the prebuild when there is no app target', () => {
    expect(() => plugin.addPrebuiltDsymsPhase(sampleProject(false))).toThrow(/no iOS application target/);
  });

  it('points at a script that exists, is executable and only works when archiving', () => {
    const script = path.join(__dirname, '..', 'copy-prebuilt-dsyms.sh');
    expect(plugin.SCRIPT).toContain('/plugins/copy-prebuilt-dsyms.sh');
    expect(fs.statSync(script).mode & 0o111).not.toBe(0);
    expect(fs.readFileSync(script, 'utf8')).toMatch(/"\$\{ACTION:-\}" != "install"/);
  });

  it('is registered in app.json', () => {
    expect(appJson.expo.plugins).toContain('./plugins/with-prebuilt-dsyms.js');
  });
});
