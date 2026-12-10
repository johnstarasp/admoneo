// iOS: the app's fonts (Manrope) in the widget extension, for the widgets and the Lock Screen countdown. expo-font
// adds fonts to the app target only, and expo-widgets regenerates the extension on every prebuild. This copies the
// same font files into the extension's bundle (its Resources build phase, reusing expo-font's file references when
// there are any) and lists them under UIAppFonts in the extension's Info.plist, which is how an extension loads them.
//
// Must be listed before "expo-widgets" in app.json's plugins (see widget-target.js).
const plist = require('@expo/plist').default;
const { withDangerousMod, withXcodeProject } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const { TARGET_NAME, addFileRef, addToPhase, ensureBuildPhase, findFileRef, findWidgetTarget } = require('./widget-target');

const PLUGIN = 'with-widget-fonts';

/** Adds the font files (by base name) to UIAppFonts, keeping what is there and never duplicating. */
function addAppFonts(infoPlist, fontFiles) {
  const current = Array.isArray(infoPlist.UIAppFonts) ? infoPlist.UIAppFonts : [];
  const names = fontFiles.map((file) => path.basename(file));
  return { ...infoPlist, UIAppFonts: [...current, ...names.filter((name) => !current.includes(name))] };
}

/** Adds each font to the widget target's Resources build phase. */
function addFontResources(project, projectRoot, fontFiles) {
  const targetUuid = findWidgetTarget(project, PLUGIN);
  const phase = ensureBuildPhase(project, targetUuid, 'PBXResourcesBuildPhase', 'Resources');
  const targetDir = path.join(projectRoot, 'ios', TARGET_NAME);
  for (const file of fontFiles) {
    const basename = path.basename(file);
    const fileRef =
      findFileRef(project, basename) ?? addFileRef(project, path.relative(targetDir, path.join(projectRoot, file)), 'file');
    addToPhase(project, phase, fileRef, basename, 'Resources');
  }
  return project;
}

const withWidgetFonts = (config, { fonts } = {}) => {
  if (!Array.isArray(fonts) || fonts.length === 0) throw new Error(`${PLUGIN}: list the font files in "fonts".`);
  config = withXcodeProject(config, (cfg) => {
    for (const file of fonts) {
      if (!fs.existsSync(path.join(cfg.modRequest.projectRoot, file))) throw new Error(`${PLUGIN}: ${file} not found.`);
    }
    cfg.modResults = addFontResources(cfg.modResults, cfg.modRequest.projectRoot, fonts);
    return cfg;
  });
  return withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const infoPlistPath = path.join(cfg.modRequest.platformProjectRoot, TARGET_NAME, 'Info.plist');
      if (!fs.existsSync(infoPlistPath)) {
        throw new Error(`${PLUGIN}: ${TARGET_NAME}/Info.plist does not exist yet. List it before "expo-widgets".`);
      }
      const infoPlist = plist.parse(fs.readFileSync(infoPlistPath, 'utf8'));
      fs.writeFileSync(infoPlistPath, plist.build(addAppFonts(infoPlist, fonts)));
      return cfg;
    },
  ]);
};

module.exports = withWidgetFonts;
module.exports.addAppFonts = addAppFonts;
module.exports.addFontResources = addFontResources;
