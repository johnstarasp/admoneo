#!/usr/bin/env python3
"""Drag a note by its handle with Maestro and report where it landed (from the app's database).

Usage: .maestro/perf/notes-drag.py <udid> <db-path> "<note title>" <to-y> [shot-name] [duration-ms=2500]
- The Notes tab must be open in My order with the note's row on screen.
- Prints the note's place in its section (1-based) before and after, read from the database.
- Maestro has no press-and-hold-then-drag, and its swipe takes no variables for points, so this writes a
  one-step flow (a slow swipe from the handle; ending near the list's bottom edge with a long duration keeps
  the finger in the auto-scroll zone for a while) to a temp file and runs it.
"""
import re
import sqlite3
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FLOW = """appId: com.johnstarasp.reminderapp
---
- swipe:
    start: {x}, {y}
    end: {x}, {to_y}
    duration: {ms}
- waitForAnimationToEnd
- takeScreenshot: {shot}
"""


def rank(db: str, title: str) -> tuple[int, str]:
    con = sqlite3.connect(db)
    row = con.execute('SELECT id, pinned FROM notes WHERE title = ? AND deleted_at IS NULL', (title,)).fetchone()
    if row is None:
        sys.exit(f'no note titled {title!r}')
    note_id, pinned = row
    order = 'pinned_position' if pinned else 'position'
    ids = [r[0] for r in con.execute(
        f'SELECT id FROM notes WHERE deleted_at IS NULL AND archived = 0 AND pinned = ? ORDER BY {order}, id', (pinned,))]
    con.close()
    return ids.index(note_id) + 1, 'pinned' if pinned else 'rest'


def handle_of(udid: str, title: str) -> tuple[int, int]:
    out = subprocess.run(['maestro', '--device', udid, 'hierarchy', '--compact'], capture_output=True, text=True).stdout
    bounds = re.compile(r'bounds=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]')
    label = re.compile('accessibilityText=' + re.escape(title) + '[,;]')
    row = next((l for l in out.splitlines() if label.search(l)), None)
    if row is None:
        sys.exit(f'{title!r} is not on screen')
    _, top, _, bottom = map(int, bounds.search(row).groups())
    for line in out.splitlines():
        if 'accessibilityText=Reorder' in line:
            x1, y1, x2, y2 = map(int, bounds.search(line).groups())
            if y1 == top and y2 == bottom:
                return (x1 + x2) // 2, (y1 + y2) // 2
    sys.exit(f'no drag handle beside {title!r} (is My order on?)')


def main() -> None:
    if len(sys.argv) < 5:
        sys.exit(__doc__)
    udid, db, title, to_y = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
    shot = sys.argv[5] if len(sys.argv) > 5 else 'drag'
    ms = int(sys.argv[6]) if len(sys.argv) > 6 else 2500
    before = rank(db, title)
    x, y = handle_of(udid, title)
    flow = Path(tempfile.mkdtemp()) / f'notes-drag-{shot}.yaml'
    flow.write_text(FLOW.format(x=x, y=y, to_y=to_y, shot=shot, ms=ms))
    subprocess.run([str(ROOT / '.maestro/e2e/run.sh'), udid, 'perf-notes', str(flow)], capture_output=True)
    time.sleep(1)
    after = rank(db, title)
    print(f'{title}: {before[1]} #{before[0]} -> {after[1]} #{after[0]} (from y={y} to y={to_y}, {ms} ms)')


if __name__ == '__main__':
    main()
