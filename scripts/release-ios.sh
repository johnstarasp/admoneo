#!/usr/bin/env bash
# Moved to ~/Projects/scripts/release-ios.sh (shared by every app). This wrapper keeps the old command working.
# Pawke's settings are in .release.env.
exec "$HOME/Projects/scripts/release-ios.sh" "$@"
