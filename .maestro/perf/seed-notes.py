#!/usr/bin/env python3
"""Write test notes straight into the app's SQLite file (much faster than driving the UI).

Usage: .maestro/perf/seed-notes.py <path/to/reminders.db> [count=120]

- Launch the app once first (it creates the schema and the default categories), then terminate it before
  running this, and relaunch afterwards.
- iOS simulator: xcrun simctl get_app_container <udid> com.johnstarasp.reminderapp data, then
  find <that dir> -name reminders.db
- Notes have mixed English / Greek titles of varying length, spread over the default categories (some
  without one), created over the past days. The first 10 are pinned. Every third note is a checklist of
  3-10 items (some ticked, so the list shows progress); the rest are text notes.
- New notes go after any notes already there (positions continue from the largest one).
- search_text mirrors normalizeForSearch / searchTextOf in src/domain/notes.ts.
"""
import json
import sqlite3
import sys
import time
import unicodedata
import uuid

CATEGORIES = ['default-general', 'default-groceries', 'default-personal', 'default-work', 'default-ideas', None]
PINNED = 10
DAY_MS = 24 * 60 * 60 * 1000

TITLES = [
    'Groceries for the weekend',
    'Ψώνια για το Σαββατοκύριακο',
    'Call the plumber',
    'Ιδέες για δώρα γενεθλίων',
    'Book club: questions for chapter 7 and the ending everyone argued about',
    'Κωδικός Wi-Fi εξοχικού',
    'Packing list',
    'Συνταγή για μουσακά όπως τη φτιάχνει η γιαγιά, με διπλή μπεσαμέλ',
    'Meeting notes',
    'Ραντεβού γιατρού',
    'Gift ideas',
    'Λίστα για το φαρμακείο',
    'Car service: tyres, oil, wipers',
    'Βιβλία που θέλω να διαβάσω φέτος',
    'Q3 planning',
    'Σημειώσεις από τη σύσκεψη της Δευτέρας για τον νέο προϋπολογισμό του τμήματος',
    'Recipes to try',
    'Διακοπές στην Κρήτη',
    'Passwords hint (not the passwords)',
    'Ασκήσεις για την πλάτη',
]
BODIES = [
    '',
    'Milk, eggs, bread, tomatoes, feta, olive oil.',
    'Γάλα, αυγά, ψωμί, ντομάτες, φέτα, ελαιόλαδο.',
    'Remember to ask about the warranty and keep the receipt in the drawer by the door.',
    'Να ρωτήσω για την εγγύηση και να κρατήσω την απόδειξη.',
    'First line\nSecond line\nThird line',
    'Τρίτη 10:30 — να πάρω μαζί τις εξετάσεις.',
    'Short.',
]
ITEMS = [
    'Milk',
    'Γάλα',
    'Passport and ID',
    'Φορτιστής κινητού',
    'Sunscreen',
    'Ψωμί ολικής',
    'Call the bank about the card that expired last month',
    'Εισιτήρια',
    'Batteries (AA)',
    'Να πάρω τα ρούχα από το καθαριστήριο πριν κλείσει',
    'Toothpaste',
    'Ντομάτες',
]
CHECKLIST_EVERY = 3  # every third note is a checklist


def checklist_items(i: int) -> list:
    """3-10 items, about a third of them ticked (open first, then done, as the app stores them)."""
    count = 3 + (i * 7) % 8
    items = [
        {'id': str(uuid.uuid4()), 'text': ITEMS[(i + k) % len(ITEMS)], 'done': k % 3 == 2}
        for k in range(count)
    ]
    return [it for it in items if not it['done']] + [it for it in items if it['done']]


def normalize_for_search(text: str) -> str:
    """Same as normalizeForSearch: NFD, drop combining marks, lower case, final sigma as sigma."""
    stripped = ''.join(ch for ch in unicodedata.normalize('NFD', text) if not unicodedata.category(ch).startswith('M'))
    return stripped.lower().replace('ς', 'σ')


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    db_path = sys.argv[1]
    count = int(sys.argv[2]) if len(sys.argv) > 2 else 120
    con = sqlite3.connect(db_path)
    cats = {row[0] for row in con.execute('SELECT id FROM note_categories WHERE deleted_at IS NULL')}
    missing = [c for c in CATEGORIES if c is not None and c not in cats]
    if missing:
        sys.exit(f'Default categories missing ({", ".join(missing)}): launch the app once first.')
    max_pos = con.execute('SELECT COALESCE(MAX(position), 0) FROM notes WHERE deleted_at IS NULL').fetchone()[0]
    max_pinned = con.execute(
        'SELECT COALESCE(MAX(pinned_position), 0) FROM notes WHERE deleted_at IS NULL AND pinned = 1'
    ).fetchone()[0]
    now = int(time.time() * 1000)
    rows = []
    for i in range(count):
        n = i + 1
        title = f'{TITLES[i % len(TITLES)]} {n}'
        checklist = i % CHECKLIST_EVERY == CHECKLIST_EVERY - 1
        items = checklist_items(i) if checklist else []
        body = '' if checklist else BODIES[i % len(BODIES)]
        pinned = i < PINNED
        created = now - (count - i) * DAY_MS // 3  # spread over the past ~count/3 days, oldest first
        rows.append((
            str(uuid.uuid4()),
            'checklist' if checklist else 'text',
            title,
            body,
            json.dumps(items, ensure_ascii=False),
            CATEGORIES[i % len(CATEGORIES)],
            1 if pinned else 0,
            0,
            max_pos + n,
            max_pinned + n if pinned else None,
            normalize_for_search(' '.join([title, body, *(it['text'] for it in items)])),
            created,
            created,
            None,
        ))
    with con:
        con.executemany(
            'INSERT INTO notes (id, kind, title, body, items_json, category_id, pinned, archived, position, '
            'pinned_position, search_text, created_at, updated_at, deleted_at) '
            'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            rows,
        )
    total = con.execute('SELECT COUNT(*) FROM notes WHERE deleted_at IS NULL').fetchone()[0]
    con.close()
    checklists = sum(1 for r in rows if r[1] == 'checklist')
    print(f'seeded {count} notes ({min(count, PINNED)} pinned, {checklists} checklists); {total} notes in {db_path}')


if __name__ == '__main__':
    main()
