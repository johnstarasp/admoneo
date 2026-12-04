#!/usr/bin/env bash
# Runs the Firestore security-rules tests against the emulator (npm run test:rules).
# The emulator needs JDK 21+, while app builds stay on JDK 17, so a suitable JDK is chosen here and
# exported for this process only: the current `java` if it is 21+, else $FIREBASE_JAVA_HOME, then
# Homebrew's openjdk, then /usr/libexec/java_home -v 21+.
set -euo pipefail

MIN_JAVA=21

# Prints the major version of the java binary $1 (e.g. 17, 21; 8 for "1.8.0_x"), or nothing.
java_major() {
  local version
  version=$("$1" -version 2>&1 | sed -n 's/.*version "\([^"]*\)".*/\1/p' | head -n 1) || return 0
  case "$version" in
    1.*) version=${version#1.} ;;
  esac
  printf '%s' "${version%%[!0-9]*}"
}

# Succeeds when $1 is a JDK home whose java is MIN_JAVA or newer.
is_suitable_home() {
  local major
  [ -n "$1" ] && [ -x "$1/bin/java" ] || return 1
  major=$(java_major "$1/bin/java")
  [ -n "$major" ] && [ "$major" -ge "$MIN_JAVA" ]
}

current_major=""
if command -v java >/dev/null 2>&1; then current_major=$(java_major "$(command -v java)"); fi

if [ -z "$current_major" ] || [ "$current_major" -lt "$MIN_JAVA" ]; then
  chosen=""
  for home in "${FIREBASE_JAVA_HOME:-}" /opt/homebrew/opt/openjdk; do
    if is_suitable_home "$home"; then chosen=$home; break; fi
  done
  if [ -z "$chosen" ] && [ -x /usr/libexec/java_home ]; then
    home=$(/usr/libexec/java_home -v "$MIN_JAVA+" 2>/dev/null || true)
    if is_suitable_home "$home"; then chosen=$home; fi
  fi
  if [ -z "$chosen" ]; then
    echo "test:rules: the Firestore emulator needs JDK $MIN_JAVA+, but java on PATH is ${current_major:-missing}." >&2
    echo "Install one (brew install openjdk) or set FIREBASE_JAVA_HOME to a JDK $MIN_JAVA+ home." >&2
    exit 1
  fi
  export JAVA_HOME=$chosen
  export PATH="$JAVA_HOME/bin:$PATH"
fi

exec firebase emulators:exec --only firestore --project demo-reminderapp "jest -c jest.rules.config.js"
