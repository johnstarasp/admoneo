#!/usr/bin/env bash
# Get the iOS app ready for a release you archive and upload yourself in Xcode.
#
# usage: scripts/release-ios.sh <patch|minor|major|build|X.Y.Z> [--skip-tests]
#   patch|minor|major|X.Y.Z  new version (0.1.0 -> 0.1.1 / 0.2.0 / 1.0.0); its build number starts at 1
#   build                    same version, next build number (re-upload after a fix)
#   --skip-tests             skip tsc, lint and jest (only when they just passed on this commit)
#
# Steps: check main is clean and current -> install packages -> typecheck, lint, tests -> raise the version
# and build number in app.json -> regenerate ios/ (expo prebuild, pods) -> commit and push the bump
# -> open the project in Xcode. Then in Xcode: Product > Archive > Distribute App > App Store Connect > Upload.
# If anything fails before the commit, app.json is put back as it was.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"

BUMP=${1:-}
TESTS=1
for arg in "${@:2}"; do
  case $arg in
    --skip-tests) TESTS=0 ;;
    *) echo "unknown option: $arg" >&2; exit 2 ;;
  esac
done
if [[ -z $BUMP ]]; then sed -n '2,12p' "$0"; exit 2; fi

step() { printf '\n\033[1;34m== %s\033[0m\n' "$*"; }
fail() { printf '\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }

# ---- 1. Clean, up-to-date main
step "Checking the repo"
[[ $(git branch --show-current) == main ]] || fail "Switch to main first (git checkout main)."
git diff --quiet && git diff --cached --quiet || fail "There are uncommitted changes. Commit or stash them first."
git pull --ff-only --quiet

# ---- 2. Packages
step "Installing packages"
npm install --no-audit --no-fund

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
trap '[[ ${DONE:-0} == 1 ]] || { git checkout -- app.json; echo "app.json restored." >&2; }' EXIT
[[ -n $TEAM ]] || fail "expo.ios.appleTeamId is missing in app.json"
echo "Version $VERSION, build $BUILD, team $TEAM"

# ---- 4. Native project from app.json (also installs pods)
step "Regenerating ios/ (expo prebuild)"
CI=1 npx expo prebuild -p ios --clean

# ---- 5. Record the bump
step "Commit and push the version"
git commit -q -m "chore(release): $VERSION (build $BUILD)" app.json
DONE=1
git push -q origin main

# ---- 6. Xcode
open ios/Admoneo.xcworkspace
cat <<EOF

Ready: Admoneo $VERSION (build $BUILD). Xcode is opening.
In Xcode:
  1. Scheme Admoneo, destination "Any iOS Device (arm64)".
  2. Product > Archive.
  3. Organizer > Distribute App > App Store Connect > Upload (keep the defaults).
Then wait for Apple's "has completed processing" email, pick build $BUILD on the $VERSION page
in App Store Connect, fill in What's New (EN + EL), and Add for Review > Submit.
EOF
