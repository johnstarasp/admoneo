// iOS: put the dSYMs of the prebuilt frameworks into the archive, so App Store Connect (and Crashlytics) can
// symbolicate crashes in them and Xcode's upload no longer says "Upload Symbols Failed: The archive did not include
// a dSYM for the React.framework / ReactNativeDependencies.framework / ExpoImage.framework ...".
//
// Why they are missing: React Native core, its dependencies, Hermes and Expo's precompiled modules come as
// prebuilt xcframeworks that CocoaPods unpacks and embeds with its own scripts, not Xcode's xcframework support.
//  - React, ReactNativeDependencies and hermesvm ship without dSYMs: React Native publishes them as separate Maven
//    downloads. Its RCT_SYMBOLICATE_PREBUILT_FRAMEWORKS=1 only covers React.framework and puts the dSYMs *inside*
//    React.framework, which CocoaPods then embeds into the app bundle.
//  - Expo's xcframeworks do ship dSYMs in each slice, and CocoaPods copies the slice next to the build products,
//    where the archive picks them up. But a pod with several xcframeworks (expo-image: ExpoImage, SDWebImage,
//    libavif, ...) copies them all into one folder with `rsync --delete`, so only the last one's dSYM survives.
//
// This adds one Run Script phase to the app target that runs only when archiving: see copy-prebuilt-dsyms.sh.
const { withXcodeProject } = require('expo/config-plugins');

const PHASE_NAME = 'Copy prebuilt framework dSYMs';
/** From ios/ (PROJECT_DIR) to the script in this folder. */
const SCRIPT = '/bin/bash "${PROJECT_DIR}/../plugins/copy-prebuilt-dsyms.sh"\n';
const APPLICATION = '"com.apple.product-type.application"';

const quote = (value) => `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;

/** Adds (or updates) the Run Script phase on the app target. Idempotent. */
function addPrebuiltDsymsPhase(project) {
  const targets = project.pbxNativeTargetSection();
  const targetUuid = Object.keys(targets).find(
    (key) => !key.endsWith('_comment') && targets[key].productType === APPLICATION,
  );
  if (!targetUuid) throw new Error('with-prebuilt-dsyms: no iOS application target found.');

  const scripts = project.hash.project.objects.PBXShellScriptBuildPhase ?? {};
  const existing = targets[targetUuid].buildPhases.find(
    ({ value }) => scripts[value] && scripts[value].name === quote(PHASE_NAME),
  );
  let phase;
  if (existing) {
    phase = scripts[existing.value];
  } else {
    ({ buildPhase: phase } = project.addBuildPhase([], 'PBXShellScriptBuildPhase', PHASE_NAME, targetUuid, {
      shellPath: '/bin/sh',
      shellScript: SCRIPT,
    }));
  }
  phase.shellScript = quote(SCRIPT);
  // "For install builds only": Xcode runs it when archiving, never in Debug / Run builds.
  phase.buildActionMask = 8;
  phase.runOnlyForDeploymentPostprocessing = 1;
  // No inputs or outputs (it works out what is missing itself): say so, instead of Xcode's "will be run during
  // every build" warning.
  phase.alwaysOutOfDate = 1;
  return project;
}

const withPrebuiltDsyms = (config) =>
  withXcodeProject(config, (cfg) => {
    cfg.modResults = addPrebuiltDsymsPhase(cfg.modResults);
    return cfg;
  });

module.exports = withPrebuiltDsyms;
module.exports.addPrebuiltDsymsPhase = addPrebuiltDsymsPhase;
module.exports.PHASE_NAME = PHASE_NAME;
module.exports.SCRIPT = SCRIPT;
