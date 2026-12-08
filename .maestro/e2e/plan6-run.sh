#!/usr/bin/env bash
# Usage: plan6-run.sh <device> <prefix e.g. iphonese-en-light-default> <title> <note>
DEV=$1; P=$2; ROOT=$(cd "$(dirname "$0")/../.." && pwd); O=$ROOT/.superpowers/qa/plan6/final; T=$(mktemp -d)
mkdir -p "$T"
maestro --device "$DEV" test --test-output-dir="$T" -e P="$P" -e TITLE="$3" -e NOTE="$4" "$ROOT/.maestro/e2e/plan6-final-tour.yaml" 2>&1 | grep -E "FAILED|COMPLETED$" | grep -v "Take screenshot\|Wait for\|Tap on\|Scroll" | tail -5
find "$T" -name "$P-*.png" -exec mv {} "$O"/ \;
rm -rf "$T"
ls "$O" | grep -c "^$P-"
