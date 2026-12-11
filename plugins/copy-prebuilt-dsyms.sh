#!/bin/bash
# Run Script phase of the app target, added by plugins/with-prebuilt-dsyms.js ("For install builds only", so it
# runs when archiving). Copies into the archive the dSYM of every prebuilt dynamic framework the app embeds, so the
# App Store Connect upload (and Crashlytics) can symbolicate crashes in them.
#
#  1. Lists the dynamic frameworks CocoaPods unpacked from xcframeworks (${PODS_XCFRAMEWORKS_BUILD_DIR}: these are
#     the exact binaries it then embeds) and their UUIDs.
#  2. Looks for dSYMs with the same UUIDs inside the xcframeworks CocoaPods copies from (Expo's precompiled modules,
#     their SDWebImage / libavif / ... dependencies and expo-modules-jsi ship them in each slice).
#  3. For React, ReactNativeDependencies and hermesvm, whose dSYMs React Native publishes on Maven, downloads the
#     matching dSYM tarball once (only the device slice is kept, in ~/Library/Caches/prebuilt-dsyms).
#  4. Copies each match to ${DWARF_DSYM_FOLDER_PATH}, which Xcode puts in the archive's dSYMs/ folder.
#
# Only a dSYM whose UUIDs match the embedded binary is copied. Nothing here can fail the archive: a dSYM that
# cannot be found or downloaded is reported as a warning (the upload then warns as before).
set -uo pipefail

if [ "${ACTION:-}" != "install" ] || [ -z "${DWARF_DSYM_FOLDER_PATH:-}" ] || [ -z "${PODS_XCFRAMEWORKS_BUILD_DIR:-}" ]; then
  exit 0
fi
if [ ! -d "${PODS_XCFRAMEWORKS_BUILD_DIR}" ]; then
  exit 0
fi

CACHE_DIR="${PREBUILT_DSYMS_CACHE_DIR:-${HOME}/Library/Caches/prebuilt-dsyms}"
MAVEN_URL="${PREBUILT_DSYMS_MAVEN_URL:-https://repo1.maven.org/maven2}"
DOWNLOAD_SECONDS="${PREBUILT_DSYMS_DOWNLOAD_SECONDS:-900}" # per tarball, so a slow network cannot stall the archive
PODFILE_LOCK="${PODS_PODFILE_DIR_PATH:-${SRCROOT}}/Podfile.lock"
FLAVOR="release"
case "${GCC_PREPROCESSOR_DEFINITIONS:-}" in *DEBUG=1*) FLAVOR="debug" ;; esac

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/prebuilt-dsyms.XXXXXX")"
trap 'rm -rf "${WORK_DIR}"' EXIT
FRAMEWORKS="${WORK_DIR}/frameworks" # "<UUID> <framework name>" per embedded binary slice
CANDIDATES="${WORK_DIR}/candidates" # "<UUID> <dSYM bundle path>"
: >"${FRAMEWORKS}"
: >"${CANDIDATES}"
mkdir -p "${DWARF_DSYM_FOLDER_PATH}"

# Prints "<UUID> <path>" for each binary (or dSYM DWARF file) given; a dSYM's path is cut back to the .dSYM bundle.
uuids_of() {
  xcrun dwarfdump --uuid "$@" 2>/dev/null |
    sed -nE 's/^UUID: ([0-9A-Fa-f-]+) \([^)]*\) (.*)$/\1 \2/p' |
    sed -E 's#(\.dSYM)/Contents/Resources/DWARF/.*$#\1#'
}

# dSYMs CocoaPods already copied next to the unpacked frameworks. Xcode's archive collects every .dSYM under the
# build products, so these get there on their own (copying them again would only add "<Name> 1.dSYM" duplicates).
# Not all of them survive: a pod with several xcframeworks (expo-image) rsyncs each one's dSYMs/ into the same
# folder with --delete, so only the last one is left.
while IFS= read -r -d '' dsym; do
  uuids_of "${dsym}"
done < <(find "${PODS_XCFRAMEWORKS_BUILD_DIR}" -type d -name '*.dSYM' -prune -print0) | cut -d' ' -f1 >"${WORK_DIR}/collected"

# Every UUID of an embedded framework that has no dSYM in the archive yet.
missing_uuids() {
  local present="${WORK_DIR}/present"
  { uuids_of "${DWARF_DSYM_FOLDER_PATH}"/*.dSYM | cut -d' ' -f1; cat "${WORK_DIR}/collected"; } | sort -u >"${present}"
  cut -d' ' -f1 "${FRAMEWORKS}" | sort -u | comm -23 - "${present}"
}

# Copies every candidate dSYM that matches a missing UUID.
copy_matches() {
  local uuid dsym
  for uuid in $(missing_uuids); do
    dsym="$(grep -m1 "^${uuid} " "${CANDIDATES}" | cut -d' ' -f2-)"
    [ -n "${dsym}" ] || continue
    [ -d "${DWARF_DSYM_FOLDER_PATH}/$(basename "${dsym}")" ] && rm -rf "${DWARF_DSYM_FOLDER_PATH}/$(basename "${dsym}")"
    echo "Copying $(basename "${dsym}") (${uuid}) from ${dsym}"
    ditto "${dsym}" "${DWARF_DSYM_FOLDER_PATH}/$(basename "${dsym}")"
  done
}

# Version of a pod in Podfile.lock ("  - hermes-engine (260318099.0.5):").
pod_version() {
  [ -f "${PODFILE_LOCK}" ] || return 0
  sed -nE "s/^  - $1 \\(([^)]+)\\):?\$/\\1/p" "${PODFILE_LOCK}" | head -n1
}

# Downloads a Maven dSYM tarball once (resuming a partial download left by an earlier archive, checked against
# Maven's .sha1) and keeps only its iOS device slice. $1: cache key, $2: URL.
fetch_dsyms() {
  local dir="${CACHE_DIR}/$1" tarball="${CACHE_DIR}/.downloads/$1.tar.gz" tmp="${CACHE_DIR}/.$1.$$"
  local deadline=$(($(date +%s) + DOWNLOAD_SECONDS)) sha1
  if [ ! -d "${dir}" ]; then
    mkdir -p "${CACHE_DIR}/.downloads"
    echo "Downloading $2"
    until curl -fL --silent --show-error --speed-limit 50000 --speed-time 20 -C - -o "${tarball}" "$2"; do
      if [ "$(date +%s)" -ge "${deadline}" ]; then
        echo "warning: [dSYMs] download of $2 did not finish in ${DOWNLOAD_SECONDS}s; the next archive resumes it"
        return 0
      fi
      sleep 2
    done
    sha1="$(curl -fsSL --max-time 30 "$2.sha1" | cut -c1-40)"
    if [ -n "${sha1}" ] && [ "$(shasum -a 1 "${tarball}" | cut -d' ' -f1)" != "${sha1}" ]; then
      echo "warning: [dSYMs] $2 does not match its .sha1; it is downloaded again next time"
      rm -f "${tarball}"
      return 0
    fi
    mkdir -p "${tmp}"
    # The device slice is ios-arm64/ (React Native) or iphoneos/ (Hermes); tar complains about the one that is
    # absent, so success is judged by what was unpacked.
    tar -xzf "${tarball}" -C "${tmp}" --include='*ios-arm64/*' --include='*iphoneos/*' 2>/dev/null
    if [ -n "$(find "${tmp}" -type d -name '*.dSYM' -print -quit)" ]; then
      mv "${tmp}" "${dir}"
      rm -f "${tarball}"
    else
      echo "warning: [dSYMs] could not unpack $2"
      rm -rf "${tmp}" "${tarball}"
      return 0
    fi
  fi
  while IFS= read -r -d '' dsym; do
    uuids_of "${dsym}" >>"${CANDIDATES}"
  done < <(find "${dir}" -type d -name '*.dSYM' -prune -print0)
}

# 1. The prebuilt dynamic frameworks that get embedded.
while IFS= read -r -d '' framework; do
  name="$(basename "${framework}" .framework)"
  binary="${framework}/${name}"
  [ -f "${binary}" ] || continue
  case "$(file -b "${binary}")" in *"dynamically linked"*) ;; *) continue ;; esac
  uuids_of "${binary}" | while read -r uuid _; do echo "${uuid} ${name}"; done >>"${FRAMEWORKS}"
done < <(find "${PODS_XCFRAMEWORKS_BUILD_DIR}" -type d -name '*.framework' -prune -print0)
[ -s "${FRAMEWORKS}" ] || exit 0

# 2. dSYMs shipped inside the xcframeworks: the ones CocoaPods' "[CP] Copy XCFrameworks" scripts unpack, wherever
#    they live (Pods, symlinks into node_modules, node_modules itself) and wherever the slice keeps its dSYM
#    (<slice>/dSYMs/ for DebugSymbolsPath, or next to the .framework).
sed -nE 's/^install_xcframework "([^"]+\.xcframework)".*/\1/p' "${PODS_ROOT}/Target Support Files"/*/*-xcframeworks.sh 2>/dev/null |
  sed "s#\${PODS_ROOT}#${PODS_ROOT}#" | sort -u >"${WORK_DIR}/xcframeworks"
while IFS= read -r xcframework; do
  while IFS= read -r -d '' dsym; do
    uuids_of "${dsym}" >>"${CANDIDATES}"
  done < <(find -L "${xcframework}" -maxdepth 4 -type d -name '*.dSYM' -prune -print0 2>/dev/null)
done <"${WORK_DIR}/xcframeworks"
copy_matches

# 3. React Native's prebuilt frameworks: dSYMs from Maven, only for what is still missing.
still_missing="$(missing_uuids)"
needs_any() {
  local uuid
  for uuid in $(grep -E " $1\$" "${FRAMEWORKS}" | cut -d' ' -f1); do
    echo "${still_missing}" | grep -qx "${uuid}" && return 0
  done
  return 1
}
rn_version="$(pod_version React-Core-prebuilt)"
deps_version="$(pod_version ReactNativeDependencies)"
hermes_version="$(pod_version hermes-engine)"
artifacts="${MAVEN_URL}/com/facebook/react/react-native-artifacts"
if needs_any React && [ -n "${rn_version}" ]; then
  fetch_dsyms "react-native-core-${rn_version}-${FLAVOR}" \
    "${artifacts}/${rn_version}/react-native-artifacts-${rn_version}-reactnative-core-dSYM-${FLAVOR}.tar.gz"
fi
if needs_any ReactNativeDependencies && [ -n "${deps_version}" ]; then
  fetch_dsyms "react-native-dependencies-${deps_version}-${FLAVOR}" \
    "${artifacts}/${deps_version}/react-native-artifacts-${deps_version}-reactnative-dependencies-dSYM-${FLAVOR}.tar.gz"
fi
if needs_any hermesvm && [ -n "${hermes_version}" ]; then
  fetch_dsyms "hermes-${hermes_version}-${FLAVOR}" \
    "${MAVEN_URL}/com/facebook/hermes/hermes-ios/${hermes_version}/hermes-ios-${hermes_version}-hermes-framework-dSYM-${FLAVOR}.tar.gz"
fi
copy_matches

# 4. Report what is still missing (the upload will name these).
for uuid in $(missing_uuids); do
  echo "warning: [dSYMs] no dSYM found for $(grep -m1 "^${uuid} " "${FRAMEWORKS}" | cut -d' ' -f2-).framework (${uuid})"
done
exit 0
