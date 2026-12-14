// iOS: the Siri / Shortcuts actions (native/siri). Apple reads an app's AppShortcutsProvider from the app binary at
// build time, so the Swift files compile into the main app target (not a pod), and import the alarm-kit module for
// the request queue and the widget's data. Their titles are localized through <lang>.lproj/Siri.strings.
const { IOSConfig, withXcodeProject } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const PLUGIN = 'with-siri';
const SOURCE_DIR = 'native/siri';
const STRINGS_FILE = 'Siri.strings';

const escape = (value) => value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');

/** The `.strings` file body for one language. */
function stringsBody(table) {
  return `${Object.entries(table)
    .map(([key, value]) => `"${escape(key)}" = "${escape(value)}";`)
    .join('\n')}\n`;
}

/** The Swift files of native/siri, sorted (relative to the project root). */
function swiftSources(projectRoot) {
  return fs
    .readdirSync(path.join(projectRoot, SOURCE_DIR))
    .filter((file) => file.endsWith('.swift'))
    .sort()
    .map((file) => path.join(SOURCE_DIR, file));
}

/** Adds the Swift files to the app target and writes + adds the Siri.strings of each language (idempotent). */
function addSiri(project, projectRoot) {
  const projectName = IOSConfig.XcodeUtils.getProjectName(projectRoot);
  const appDir = path.join(projectRoot, 'ios', projectName);
  // The app's group has no path of its own, so a file's path is relative to ios/.
  const iosDir = path.join(projectRoot, 'ios');
  for (const file of swiftSources(projectRoot)) {
    project = IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
      filepath: path.relative(iosDir, path.join(projectRoot, file)),
      groupName: projectName,
      project,
    });
  }
  const tables = require(path.join(projectRoot, SOURCE_DIR, 'strings.js'));
  const supporting = path.join(appDir, 'Supporting');
  for (const [lang, table] of Object.entries(tables)) {
    const dir = path.join(supporting, `${lang}.lproj`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, STRINGS_FILE), stringsBody(table));
    const groupName = `${projectName}/Supporting/${lang}.lproj`;
    const group = IOSConfig.XcodeUtils.ensureGroupRecursively(project, groupName);
    if (!group?.children.some(({ comment }) => comment === STRINGS_FILE)) {
      project = IOSConfig.XcodeUtils.addResourceFileToGroup({
        filepath: path.relative(supporting, path.join(dir, STRINGS_FILE)),
        groupName,
        project,
        isBuildFile: true,
      });
    }
  }
  return project;
}

const withSiri = (config) =>
  withXcodeProject(config, (cfg) => {
    if (!fs.existsSync(path.join(cfg.modRequest.projectRoot, SOURCE_DIR))) throw new Error(`${PLUGIN}: ${SOURCE_DIR} not found.`);
    cfg.modResults = addSiri(cfg.modResults, cfg.modRequest.projectRoot);
    return cfg;
  });

module.exports = withSiri;
module.exports.addSiri = addSiri;
module.exports.stringsBody = stringsBody;
