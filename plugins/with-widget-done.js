// iOS: the widget's "Done" button needs native code in the widget extension (expo-widgets runs a tap there, in its own
// App Intent). This compiles the alarm-kit module's widget-done files into ExpoWidgetsTarget: the same files the app
// compiles through the module's pod (see modules/alarm-kit/ios/WidgetDone/WidgetDoneHook.swift), so there is one copy.
//
// Must be listed before "expo-widgets" in app.json's plugins (see widget-target.js).
const { withXcodeProject } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const { TARGET_NAME, addFileRef, addToPhase, ensureBuildPhase, findWidgetTarget } = require('./widget-target');

const PLUGIN = 'with-widget-done';

/** The module's files the extension compiles, from the project root. */
const SOURCES = [
  'modules/alarm-kit/ios/WidgetDone/WidgetDoneQueue.swift',
  'modules/alarm-kit/ios/WidgetDone/WidgetDoneHook.swift',
  'modules/alarm-kit/ios/WidgetDone/WidgetDoneLoader.m',
];

const fileType = (file) => (file.endsWith('.swift') ? 'sourcecode.swift' : 'sourcecode.c.objc');

/** Adds the sources to the widget target's Sources build phase (once). */
function addWidgetDoneSources(project, projectRoot) {
  const targetUuid = findWidgetTarget(project, PLUGIN);
  const phase = ensureBuildPhase(project, targetUuid, 'PBXSourcesBuildPhase', 'Sources');
  const refs = project.pbxFileReferenceSection();
  const targetDir = path.join(projectRoot, 'ios', TARGET_NAME);
  for (const file of SOURCES) {
    const relative = path.relative(targetDir, path.join(projectRoot, file));
    const existing = Object.keys(refs).find((key) => typeof refs[key] === 'object' && refs[key].path === `"${relative}"`);
    const fileRef = existing ?? addFileRef(project, relative, fileType(file));
    addToPhase(project, phase, fileRef, path.basename(file), 'Sources');
  }
  return project;
}

const withWidgetDone = (config) =>
  withXcodeProject(config, (cfg) => {
    for (const file of SOURCES) {
      if (!fs.existsSync(path.join(cfg.modRequest.projectRoot, file))) throw new Error(`${PLUGIN}: ${file} not found.`);
    }
    cfg.modResults = addWidgetDoneSources(cfg.modResults, cfg.modRequest.projectRoot);
    return cfg;
  });

module.exports = withWidgetDone;
module.exports.addWidgetDoneSources = addWidgetDoneSources;
module.exports.SOURCES = SOURCES;
