#!/usr/bin/env bash
# Build the iOS app locally with Xcode and upload it to App Store Connect.
#
# usage: scripts/release-ios.sh <patch|minor|major|build|X.Y.Z> [--no-upload] [--skip-tests]
#   patch|minor|major|X.Y.Z  new version (0.1.0 -> 0.1.1 / 0.2.0 / 1.0.0); its build number starts at 1
#   build                    same version, next build number (re-upload after a fix)
#   --no-upload              archive and export an .ipa into build/ios, but don't upload, commit or tag
#                            (works on any branch; app.json is put back afterwards)
#   --skip-tests             skip tsc, lint and jest (only when they just passed on this commit)
#
# Needs .release.env in the repo root (git-ignored), with the App Store Connect API key:
#   ASC_KEY_ID=...  ASC_ISSUER_ID=...  ASC_KEY_PATH=/absolute/path/AuthKey_XXXX.p8
# The key is only passed to xcodebuild by path; this script never reads or prints it.
#
# Steps: checks -> bump app.json -> expo prebuild -> xcodebuild archive -> export + upload -> commit, push, tag.
# If anything fails before the upload, app.json is put back as it was.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"

BUMP=${1:-}
UPLOAD=1
TESTS=1
for arg in "${@:2}"; do
  case $arg in
    --no-upload) UPLOAD=0 ;;
    --skip-tests) TESTS=0 ;;
    *) echo "unknown option: $arg" >&2; exit 2 ;;
  esac
done
if [[ -z $BUMP ]]; then sed -n '2,16p' "$0"; exit 2; fi

step() { printf '\n\033[1;34m== %s\033[0m\n' "$*"; }
fail() { printf '\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }

# ---- 1. Credentials
[[ -f .release.env ]] && set -a && . ./.release.env && set +a
: "${ASC_KEY_ID:?set ASC_KEY_ID in .release.env}" "${ASC_ISSUER_ID:?set ASC_ISSUER_ID in .release.env}"
: "${ASC_KEY_PATH:?set ASC_KEY_PATH in .release.env}"
[[ -f $ASC_KEY_PATH ]] || fail "API key file not found: $ASC_KEY_PATH"
AUTH=(-allowProvisioningUpdates -authenticationKeyPath "$ASC_KEY_PATH"
      -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")

# ---- 2. Clean, up-to-date main
step "Checking the repo"
if [[ $UPLOAD == 1 ]]; then
  [[ $(git branch --show-current) == main ]] || fail "Switch to main first (git checkout main)."
  git diff --quiet && git diff --cached --quiet || fail "There are uncommitted changes. Commit or stash them first."
  git pull --ff-only --quiet
else
  git diff --quiet -- app.json || fail "app.json has uncommitted changes. Commit or stash them first."
fi

if [[ $TESTS == 1 ]]; then
  step "Typecheck, lint, tests"
  npx tsc --noEmit
  npx expo lint
  npx jest --silent
fi

# ---- 3. New version and build number in app.json
step "Version"
read -r VERSION BUILD TEAM < <(BUMP="$BUMP" node -e '
  const fs = require("fs");
  const j = JSON.parse(fs.readFileSync("app.json", "utf8"));
  const e = j.expo, b = process.env.BUMP;
  let [M, m, p] = e.version.split(".").map(Number);
  let build = Number(e.ios.buildNumber || 0) + 1;
  if (b === "build") {
  } else if (b === "patch") { p++; build = 1; }
  else if (b === "minor") { m++; p = 0; build = 1; }
  else if (b === "major") { M++; m = 0; p = 0; build = 1; }
  else if (/^\d+\.\d+\.\d+$/.test(b)) {
    if (b === e.version) { console.error("That is the current version; use \"build\" to re-upload it."); process.exit(1); }
    [M, m, p] = b.split(".").map(Number); build = 1;
  } else { console.error("Unknown bump: " + b); process.exit(1); }
  e.version = `${M}.${m}.${p}`;
  e.ios.buildNumber = String(build);
  fs.writeFileSync("app.json", JSON.stringify(j, null, 2) + "\n");
  console.log(e.version, build, e.ios.appleTeamId || "");
')
[[ -n ${VERSION:-} ]] || fail "Could not work out the new version."
[[ -n $TEAM ]] || fail "expo.ios.appleTeamId is missing in app.json"
trap '[[ ${DONE:-0} == 1 ]] || { git checkout -- app.json; echo "app.json restored." >&2; }' EXIT
echo "Version $VERSION, build $BUILD, team $TEAM"

# ---- 4. Native project from app.json
step "Regenerating ios/ (expo prebuild)"
CI=1 npx expo prebuild -p ios --clean

# ---- 5. Archive
OUT="$ROOT/build/ios/$VERSION-$BUILD"
rm -rf "$OUT"; mkdir -p "$OUT"
step "Archiving (log: build/ios/$VERSION-$BUILD/archive.log)"
if ! xcodebuild -workspace ios/Admoneo.xcworkspace -scheme Admoneo -configuration Release \
    -destination 'generic/platform=iOS' -archivePath "$OUT/Admoneo.xcarchive" \
    DEVELOPMENT_TEAM="$TEAM" CODE_SIGN_STYLE=Automatic "${AUTH[@]}" archive > "$OUT/archive.log" 2>&1; then
  grep -E "error:|\*\* ARCHIVE FAILED" "$OUT/archive.log" | head -20
  fail "Archive failed. Full log: $OUT/archive.log"
fi

# ---- 6. Export (+ upload)
DEST=export; [[ $UPLOAD == 1 ]] && DEST=upload
cat > "$OUT/ExportOptions.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>$DEST</string>
  <key>teamID</key><string>$TEAM</string>
  <key>signingStyle</key><string>automatic</string>
  <key>uploadSymbols</key><true/>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
EOF
step "$([[ $UPLOAD == 1 ]] && echo "Uploading to App Store Connect" || echo "Exporting the .ipa") (log: build/ios/$VERSION-$BUILD/export.log)"
if ! xcodebuild -exportArchive -archivePath "$OUT/Admoneo.xcarchive" -exportOptionsPlist "$OUT/ExportOptions.plist" \
    -exportPath "$OUT/export" "${AUTH[@]}" > "$OUT/export.log" 2>&1; then
  grep -E "error|Error|EXPORT FAILED" "$OUT/export.log" | head -20
  fail "Export/upload failed. Full log: $OUT/export.log"
fi

if [[ $UPLOAD == 0 ]]; then
  echo "Exported to $OUT/export (not uploaded). app.json is restored."
  exit 0
fi

# ---- 7. Record the release in git
step "Commit, push, tag"
DONE=1
git commit -q -m "chore(release): $VERSION (build $BUILD)" app.json
git push -q origin main
if git rev-parse -q --verify "refs/tags/v$VERSION" >/dev/null; then
  echo "Tag v$VERSION already exists (earlier build of this version); left as is."
else
  git tag -a "v$VERSION" -m "Admoneo $VERSION" && git push -q origin "v$VERSION"
fi

cat <<EOF

Uploaded Admoneo $VERSION (build $BUILD).
Next:
  1. Wait for Apple's "has completed processing" email (5-15 min).
  2. App Store Connect -> the $VERSION version page: pick build $BUILD, fill in What's New (EN + EL),
     then Add for Review -> Submit.
EOF
