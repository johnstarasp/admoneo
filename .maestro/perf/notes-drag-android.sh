#!/usr/bin/env bash
# Notes drag on an Android emulator with a held finger (auto-scroll at the list's edge), plus seeding and order checks.
# Needs an emulator image that allows `adb root` (to reach the release app's database) and the app's Notes tab open
# in My order for `drag`.
#
#   notes-drag-android.sh seed  <serial> [count=120]   write notes with seed-notes.py (stops the app first)
#   notes-drag-android.sh order <serial> [limit=20]    the "Notes" section (not pinned) in its stored order
#   notes-drag-android.sh drag  <serial> "<title>" [edge-y] [hold-s=4]
#        press the note's drag handle, move down to edge-y (default: just above the tab bar), keep the finger there
#        for hold-s seconds (repeated MOVE events at the same point, so the list keeps auto-scrolling), release.
#        SHOT=<file.png> also saves a screenshot just before the release.
set -euo pipefail
CMD=$1; SERIAL=$2; shift 2
PKG=com.johnstarasp.reminderapp
DIR=$(cd "$(dirname "$0")" && pwd)
DEV_DB=/data/data/$PKG/files/SQLite/reminders.db
A() { adb -s "$SERIAL" "$@"; }

case "$CMD" in
  seed)
    COUNT=${1:-120}
    TMP=$(mktemp -d)
    A root >/dev/null; sleep 2
    A shell am force-stop $PKG
    for f in reminders.db reminders.db-wal reminders.db-shm; do A pull "/data/data/$PKG/files/SQLite/$f" "$TMP/$f" >/dev/null 2>&1 || true; done
    sqlite3 "$TMP/reminders.db" 'PRAGMA wal_checkpoint(TRUNCATE);' >/dev/null
    python3 "$DIR/seed-notes.py" "$TMP/reminders.db" "$COUNT"
    sqlite3 "$TMP/reminders.db" 'PRAGMA wal_checkpoint(TRUNCATE);' >/dev/null
    OWNER=$(A shell stat -c %U "$DEV_DB" | tr -d '\r')
    A push "$TMP/reminders.db" "$DEV_DB" >/dev/null
    A shell "rm -f $DEV_DB-wal $DEV_DB-shm; chown $OWNER:$OWNER $DEV_DB; restorecon $DEV_DB" >/dev/null 2>&1
    rm -rf "$TMP"
    ;;
  order)
    LIMIT=${1:-20}
    A shell "sqlite3 $DEV_DB \"SELECT title FROM notes WHERE deleted_at IS NULL AND archived = 0 AND pinned = 0 ORDER BY position, id LIMIT $LIMIT\"" | tr -d '\r' | nl
    ;;
  drag)
    TITLE=$1; HOLD=${3:-4}
    XML=$(mktemp)
    A exec-out uiautomator dump /dev/tty >"$XML" 2>/dev/null
    # The row (content-desc starts with the title) and the "Reorder" handle on the same line.
    read -r HX HY TABTOP < <(python3 - "$TITLE" "$XML" <<'PY'
import re, sys
title = sys.argv[1]
xml = open(sys.argv[2], encoding='utf-8').read()
nodes = re.findall(r'<node [^>]*?content-desc="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', xml)
row = next(((int(t), int(b)) for d, l, t, r, b in nodes if d == title or d.startswith(title + ',')), None)
if row is None:
    sys.exit(f'{title!r} is not on screen')
handle = next(((int(l) + int(r)) // 2 for d, l, t, r, b in nodes if d == 'Reorder' and (int(t), int(b)) == row), None)
if handle is None:
    sys.exit(f'no drag handle beside {title!r} (is My order on?)')
tabs = [int(t) for d, l, t, r, b in nodes if d in ('Home', 'Notes', 'History', 'Settings')]
print(handle, (row[0] + row[1]) // 2, min(tabs) if tabs else 2100)
PY
)
    rm -f "$XML"
    EDGE=${2:-$((TABTOP - 20))}
    A shell input motionevent DOWN "$HX" "$HY"
    sleep 0.6                                   # longer than the handle's long press (150 ms)
    Y=$HY
    while [ "$Y" -lt "$EDGE" ]; do Y=$((Y + 60)); [ "$Y" -gt "$EDGE" ] && Y=$EDGE; A shell input motionevent MOVE "$HX" "$Y"; done
    END=$(( $(date +%s) + HOLD ))
    while [ "$(date +%s)" -lt "$END" ]; do A shell input motionevent MOVE "$HX" "$EDGE"; done
    # SHOT=<file.png>: a screenshot with the finger still down, to compare with where the row lands.
    if [ -n "${SHOT:-}" ]; then A exec-out screencap -p >"$SHOT"; A shell input motionevent MOVE "$HX" "$EDGE"; fi
    A shell input motionevent UP "$HX" "$EDGE"
    echo "dragged '$TITLE' from y=$HY to y=$EDGE, held ${HOLD}s"
    ;;
  *) sed -n '2,11p' "$0"; exit 1 ;;
esac
