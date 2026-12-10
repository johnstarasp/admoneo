#!/usr/bin/env bash
# Full iOS/Android E2E pass on one device from a clean app state.
# Usage: .maestro/e2e/suite.sh <device-id> <label>
set -u
DEV=$1; LABEL=$2; DIR=$(cd "$(dirname "$0")" && pwd)
for f in 01-cold-launch 02-add-sheet 03-add-more 03b-add-later 04-home-actions 05-detail 06-history 07-settings 08-dark-greek-tour 09-tabs 10-notes 11-categories 12-checklist 13-pins-home 14-note-reminder 15-note-swipe; do
  extra=""; [ "$f" = 08-dark-greek-tour ] && extra="-e TAG=light-en"
  SUFFIX=$([ "$f" = 08-dark-greek-tour ] && echo light-en || echo "") "$DIR/run.sh" "$DEV" "$LABEL" "$DIR/$f.yaml" $extra | grep -E "FAILED|rc=" | head -5
done
