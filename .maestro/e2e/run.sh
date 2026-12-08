#!/usr/bin/env bash
# Usage: .maestro/e2e/run.sh <device-udid|emulator-5554> <device-label> <flow.yaml> [more maestro args]
# Set SUFFIX=<tag> to keep runs of the same flow apart. Screenshots land in .superpowers/qa/<device-label>/<flow-name>/*.png
set -euo pipefail
DEV=$1; LABEL=$2; FLOW=$3; shift 3
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
NAME=$(basename "$FLOW" .yaml)${SUFFIX:+-$SUFFIX}
OUT="$ROOT/.superpowers/qa/$LABEL/$NAME"
mkdir -p "$OUT"
START=$(date +%s)
set +e
maestro --device "$DEV" test --test-output-dir="$OUT" "$@" "$FLOW" 2>&1 | grep -v "^$" | tail -60
RC=${PIPESTATUS[0]}
find "$OUT" -name "*.png" -mindepth 2 -exec mv {} "$OUT"/ \;
find "$OUT" -name maestro.log -exec cp {} "$OUT/maestro.log" \; 2>/dev/null || true
find "$OUT" -mindepth 1 -maxdepth 1 -type d -exec rm -rf {} +
echo "[$LABEL] $NAME rc=$RC elapsed=$(( $(date +%s)-START ))s"
exit $RC
