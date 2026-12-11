// Helpers for the plugins that add to expo-widgets' widget extension target (ExpoWidgetsTarget): it owns that
// target and regenerates it on every prebuild, so ours only add to it, after it exists.
//
// Ordering: Expo runs a mod registered *earlier* in app.json's `plugins` *later*. These plugins must therefore be
// listed before expo-widgets (and before expo-font, whose font file references they reuse), so that their mods see
// the target, its folder and its Info.plist. `findWidgetTarget` fails the prebuild with that advice otherwise.
const path = require('path');

const TARGET_NAME = 'ExpoWidgetsTarget';

const unquote = (value) => (typeof value === 'string' ? value.replace(/^"(.*)"$/, '$1') : value);

/** The widget extension's native target uuid; throws (with how to fix it) when expo-widgets has not added it yet. */
function findWidgetTarget(project, plugin) {
  const targets = project.pbxNativeTargetSection();
  const uuid = Object.keys(targets).find((key) => !key.endsWith('_comment') && unquote(targets[key].name) === TARGET_NAME);
  if (!uuid) {
    throw new Error(
      `${plugin}: the ${TARGET_NAME} target does not exist yet. List ${plugin} before "expo-widgets" in app.json's plugins.`,
    );
  }
  return uuid;
}

/** The target's build phase of `type` (e.g. PBXResourcesBuildPhase), created when missing. */
function ensureBuildPhase(project, targetUuid, type, name) {
  const section = project.hash.project.objects[type] ?? {};
  const target = project.pbxNativeTargetSection()[targetUuid];
  const existing = target.buildPhases.find((phase) => section[phase.value]);
  if (existing) return section[existing.value];
  project.addBuildPhase([], type, name, targetUuid, 'app_extension', '""');
  const created = target.buildPhases.find((phase) => (project.hash.project.objects[type] ?? {})[phase.value]);
  return project.hash.project.objects[type][created.value];
}

/** The file reference whose name or path ends in `basename`, if any. */
function findFileRef(project, basename) {
  const refs = project.pbxFileReferenceSection();
  return Object.keys(refs).find((key) => {
    const ref = refs[key];
    if (typeof ref !== 'object' || ref === null) return false;
    return unquote(ref.name) === basename || path.basename(unquote(ref.path) ?? '') === basename;
  });
}

/** Adds `fileRef` to `phase` (one build file per file reference and phase). */
function addToPhase(project, phase, fileRef, basename, phaseName) {
  const buildFiles = project.pbxBuildFileSection();
  if (phase.files.some(({ value }) => buildFiles[value]?.fileRef === fileRef)) return;
  const uuid = project.generateUuid();
  project.addToPbxBuildFileSection({ uuid, fileRef, basename, group: phaseName });
  phase.files.push({ value: uuid, comment: `${basename} in ${phaseName}` });
}

/** A new file reference in the widget target's group, for a file at `relativePath` from ios/ExpoWidgetsTarget. */
function addFileRef(project, relativePath, lastKnownFileType) {
  const groupKey = project.findPBXGroupKey({ name: TARGET_NAME });
  if (!groupKey) throw new Error(`The ${TARGET_NAME} group does not exist.`);
  const uuid = project.generateUuid();
  const basename = path.basename(relativePath);
  project.hash.project.objects.PBXFileReference[uuid] = {
    isa: 'PBXFileReference',
    lastKnownFileType,
    name: `"${basename}"`,
    path: `"${relativePath}"`,
    sourceTree: '"<group>"',
  };
  project.hash.project.objects.PBXFileReference[`${uuid}_comment`] = basename;
  project.getPBXGroupByKey(groupKey).children.push({ value: uuid, comment: basename });
  return uuid;
}

module.exports = { TARGET_NAME, findWidgetTarget, ensureBuildPhase, findFileRef, addToPhase, addFileRef };
