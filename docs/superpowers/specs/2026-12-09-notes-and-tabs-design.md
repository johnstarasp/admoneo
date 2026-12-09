# Notes and bottom tabs: Design

Status: approved by the owner on 2026-12-09 · 2026-12-09 · builds on [the app design](2026-12-03-reminder-app-design.md)

## 1. Intent and why

The owner has used the app day to day and found it needs a place to keep things that are **important but have no time**: a gate code, a grocery list, an idea. Today the only container is a reminder, which always has a time. The new **Notes** tab holds them.

The important ones must be visible **the moment the app opens**: pinned notes show on Home, above "Next up".

To make room, the app moves to four bottom tabs: **Home · Notes · History · Settings**. History and Settings are now opened from Home's header buttons; they become tabs instead.

## 2. Goals

1. Four native bottom tabs: Home, Notes, History, Settings.
2. Notes, each either **text** or **checklist** (the user picks per note, and can switch later).
3. **Categories** created by the user, each with a name, a colour and an icon. Five defaults are created on first launch; all of them can be edited or deleted.
4. **Pin** a note: it goes to the top of Notes **and** shows on Home (at most 3 there).
5. Order and filters:
   - Drag notes into **My order**.
   - Sort by newest or oldest created.
   - Filter by one category, or by **Archived**.
   - **Search** across titles, text and checklist items.
6. **Make reminder** from a note:
   - Opens the Add sheet prefilled, so the user only picks a time.
   - The note stays, linked to the reminder.
   - The note shows the history of every reminder made from it.
7. **Archive** a note: it leaves the list and Home without being lost. Its linked reminders keep working.
8. A one-time **tip card** teaches the long-press shortcuts.
9. Notes and categories **sync** with the account, like reminders.
10. **Proven performance:** more than 100 notes scroll and reorder smoothly on an iPhone SE release build.

## 3. Non-goals (this version)

- Rich text, images, attachments or links in notes.
- More than one category per note, or nested categories.
- Sharing notes with other people.
- Notes appearing in the History tab (it stays reminders-only).
- Reminders on individual checklist items.
- **Renaming the app** ("Nudge" is taken as an exact App Store name; the owner will decide later). Rename work is a separate step and is not part of this design.

## 4. Anti-goals (a failure even if it "works")

- Home gets crowded: pinned notes push "Next up" out of view on an iPhone SE.
- Dragging or scrolling with 100+ notes stutters, or a dropped note lands in the wrong place.
- A note's text is lost: on a type switch, an archive, or a category deletion.
- Linked reminders stop ringing because their note was archived or deleted.
- New screens break at large text sizes, in Greek or in dark mode.
- The long-press actions are only reachable by long-press.

## 5. Constraints and facts

- **Expo SDK 58, React Native 0.88, New Architecture, React Compiler on.** Reanimated 4.7, Gesture Handler 3.3.
- **Tabs:** use `NativeTabs` from **`expo-router/native-tabs`**, stable in SDK 58.
  - It cannot report its own height.
  - Labels use the system font.
  - Android allows at most 5 tabs.
  - It can hide itself on pushed screens through the `hidden` prop.
- **Drag to reorder:** use **`react-native-reorderable-list`** (owner-approved fallback).
  - The owner's first choice, `react-native-draggable-flatlist`, was checked and rejected. Its last release is 4.0.3 from May 2025. It uses `InteractionManager`, which RN 0.87 removed, so the drop is broken on 0.88 (upstream issue #627, fix PR #628 unreleased). It also has an open report of flicker on the New Architecture.
  - reorderable-list was last released in November 2026 and is used on SDK 58. It builds on Reanimated and Gesture Handler, so it adds no new native code.
- **Data:**
  - SQLite (expo-sqlite) is the source of truth. The schema is at **version 4**; this adds **version 5**.
  - Triggers queue changes in `sync_outbox`.
  - Screens read through `useLiveQuery` and refresh on `notifyChanged`.
  - Settings live in the key-value table.
- **Sync:**
  - Firestore path `users/{uid}/{coll}/{id}`. The rules currently allow `coll in ['reminders','occurrences']`.
  - Last write wins, by `updatedAt`. Deletes are tombstones.
- **Component rules** (AGENTS.md) apply to every new or changed component:
  - pure views plus `…Container` logic wrappers
  - constants in `constants.ts`
  - one component per file
  - arrow functions
- **No user content in analytics:** no note titles, text, category names or ids.
- **Languages:** English and Greek. Every new string goes in both locale files.
- **Text size:** large text is supported up to the accessibility sizes on the iPhone SE.

## 6. Approaches considered

### 6.1 Tab bar
- **A. Native tabs** (`expo-router/native-tabs`). **Chosen by the owner.**
  - The system tab bar: glass on iOS 26, Material on Android.
  - Large text, VoiceOver and right-to-left support come for free, and it matches the app's native stack and glass add button.
  - Costs: system font on labels, and the bar's height can't be measured.
- **B. Custom tabs drawn in JS.** Full control over the look (Manrope, exact colours). But accessibility, large text and the glass look would all be ours to build, and it would never feel quite like the system. Rejected.

### 6.2 Drag to reorder
- **react-native-draggable-flatlist:** the owner's first choice. Rejected because it is broken on RN 0.88 (see §5).
- **react-native-reorderable-list:** **chosen**.
- **Hand-built on Gesture Handler plus Reanimated:** rejected. It's more code to maintain, for no gain over a maintained library.

### 6.3 Storing checklist items
- **Inside the note row**, as a JSON array: **chosen** (designer's call).
  - One note is one row and one cloud document, so sync and conflicts stay per note.
  - Cost: ticking items on two devices at the same moment keeps only the later change.
- **A separate `note_items` table:** finer-grained sync, but three times the sync and rules work. Rejected for this version.

## 7. Product decisions

### 7.1 Navigation

```
(tabs)  Home · Notes · History · Settings        ← NativeTabs
  pushed over the tabs (tab bar hidden):  reminder/[id], note/[id], categories
  sheets over everything:                 reminder/new, reminder/[id]/edit, note/new, note/[id]/edit (if separate)
```

- **Home** loses its History and Settings header buttons. Everything else on Home stays as it is today.
- **Tab icons** use SF Symbols on iOS and Material icons on Android:

  | Tab | Icon |
  |---|---|
  | Home | house |
  | Notes | note / sticky note |
  | History | clock arrow |
  | Settings | gear |

  Labels are translated.
- **The + button** on Home, and the new one on Notes, float above the tab bar. They sit at a fixed distance above the bottom safe area that clears the bar. The value is tuned per platform and checked on the iPhone SE and iPhone 17, at default and largest text. Lists get bottom padding so their last row is never hidden.
- **Deep links and notification taps** that open a reminder must still work from any tab.

### 7.2 Notes list (Notes tab)

```
 Notes                          ⇅ My order
 🔍 Search notes
 [All] [🛒 Groceries] [💼 Work] … [Archived] [✎ Edit]
 📌 ┃ Gate code 4821                    🙂
 ───┃──────────────────────────────────────
  ⋮⋮┃ Milk, eggs, coffee         3/8    🛒
  ⋮⋮┃ Q1 report ideas                   💼
                                    ( + )
 [ Home | Notes | History | Settings ]
```

- **Rows** show:
  - the category colour bar and category icon
  - the title (or the first line of the text if there's no title)
  - a one-line preview
  - checklist progress, like "3/8"
  - a pin mark if pinned
  - a small ⏰ mark if a reminder made from it is still upcoming
- **Sections:** pinned notes first, always in their own section. Then the rest.
- **Sort** (a menu in the header):
  - **My order** (the default): drag handles show, and long-press-and-drag reorders.
  - **Newest first** / **Oldest first**, by creation time. No dragging in these.
  - Pinned notes keep their own My order in every sort. Dragging is allowed inside the pinned section and inside the rest, never between them; pinning is done with Pin.
- **Filter chips** (one at a time): All · each category · No category (only if any note has none) · **Archived** · ✎ Edit categories.
- **Search** matches the title, text and checklist items, case- and accent-insensitive, so Greek "καφες" finds "καφές". It applies on top of the filter. Dragging is off while searching.
- **Long-press** a row for a menu: Pin/Unpin · Make reminder · Archive · Delete. On iOS this is the native context menu.
- **Tip card** (one time, at the top, the first time Notes has at least one note): "Press and hold a note to pin, make a reminder, archive or delete it." with a **Got it** button. It never shows again after Got it. The same pattern as Home's sign-in card.
- **Empty state:** explains what notes are for, with a button to add the first note.

### 7.3 A note (note screen)

- **Create:** the + button asks **Text** or **Checklist**, then opens the editor with the keyboard up.
- **Fields:**
  - title (optional)
  - category (optional; a picker showing each category's icon and colour)
  - the body: text or checklist
- **Saving** is automatic as you type, like Apple Notes, with no Save button (owner-approved).
  - A write happens about 500 ms after typing stops, plus right away when leaving the note or when the app goes to the background. Never on every key press.
  - Sync sends only the latest state of a note.
  - While the keyboard is up, a **Done** button at the top right closes it. The text is already saved.
  - An empty note (no title, no text, no items) is discarded on leaving.
- **Checklist editing:**
  - Return adds an item, and backspace on an empty item removes it.
  - Tapping an item's box ticks it: it is struck through and moves to the bottom, under the open items.
  - Open items can be dragged to reorder.
  - **Untick all** resets the list.
- **Switching type** (a menu action):
  - Text → checklist: each non-empty line becomes an item.
  - Checklist → text: each item becomes a line. Ticks are lost, so this asks first.
- **Actions** shown as buttons on the screen, so they never depend on the long-press: Pin, Make reminder, Archive/Unarchive, Delete (asks first).
- **The Reminders section** lists every reminder made from this note, newest first. Each row shows the title, its next time or final state (upcoming, done, missed, stopped) and the date. Tapping one opens the reminder. The section is hidden when the list is empty.

### 7.4 Make reminder (note → reminder)

- **Opens the existing Add sheet**, prefilled:
  - **title** = the note's title; if it has none, the first line of the text, or the first open checklist item
  - **reminder note** = the note's text; for a checklist, its open items, one per line, as "• item"
  - capped at the existing limits (title 200 characters, note 1000)
- The user picks a time and taps Add. Cancelling creates nothing.
- **The saved reminder records `noteId`.** The copy is a snapshot: later edits to the note don't change the reminder.
- **On the reminder's detail screen**, a line "From note: <title>" opens the note. If the note was deleted, the line is gone. If it's archived, the line still opens it.
- **One note can have many reminders over time.**

### 7.5 Pins on Home

```
 Reminders
 ┌──────────────────────────────┐
 │ 📌 Gate code 4821            │  ← one line each, max 3, in pinned My order
 │ 📌 Bring passport Friday     │
 │              See all notes › │  ← only when more than 3 are pinned
 └──────────────────────────────┘
 ┌ NEXT UP ─────────────────────┐
```

- **Place:** above "Next up", below the header and any consent/sign-in card. Hidden when nothing is pinned.
- **Each pinned note** is one line with its category colour. Tapping it opens the note.
- **"See all notes ›"** shows only when more than 3 are pinned. It opens the Notes tab.
- **Large text** (owner's choice): when `useTextScale().isLarge` is true, Home shows **1** pinned note plus "See all notes ›" (whenever more than 1 is pinned). At normal sizes it shows up to 3. Each line stays one line, truncated. "Next up" must stay visible above the fold on an iPhone SE at default text size and at the largest accessibility size; check both with screenshots. The limit (3 or 1) is computed in the container and passed to the pure card as a prop.

### 7.6 Categories

- **Defaults**, created once on first launch after the update, or on a fresh install. The colours are mapped to the app palette tokens:

  | Category | Icon | Colour |
  |---|---|---|
  | General | 📝 | grey |
  | Groceries | 🛒 | green |
  | Personal | 🙂 | blue |
  | Work | 💼 | orange |
  | Ideas | 💡 | yellow |

  - A default category shows its name in the app's current language until the user renames it. After that the user's text is kept as typed.
  - Defaults have **fixed ids** (`default-general`, `default-groceries`, …) and are inserted only if that id has never existed locally (a tombstone counts). Two devices seeding offline therefore write the same documents, and sync merges them instead of duplicating. A default the user deleted stays deleted after a sync.
- **The Edit categories screen** (from the ✎ chip):
  - list, add, rename, change colour, change icon, drag to reorder (this sets the chip order), delete
  - **Colours:** about 12 swatches, each passing 4.5:1 contrast for its use, in light and dark. These get a contrast test like the existing palette tests.
  - **Icons:** about 40 from the Material Symbols set the app already ships.
- **Delete** asks: "Notes in this category will move to No category." Notes are never deleted with their category. In one transaction the category gets a tombstone and each of its notes gets `categoryId = null` plus a new `updatedAt`, so the change syncs. Readers also treat a note whose category is missing or deleted as "No category", which covers an edit made on another device at the same time.
- **Names:** must be unique, ignoring case. At most 30 characters.

### 7.7 Archive

- **Archive** is in the long-press menu and on the note screen. An archived note leaves the list, the search over All, and Home. It is also unpinned. Its My-order `position` is kept, so **Unarchive** puts it back where it was (not pinned).
- The **Archived** filter shows archived notes, which can be opened, unarchived or deleted.
- **Linked reminders are untouched.** They ring, show on Home and keep their history, and the archived note's Reminders section still lists them.

### 7.8 Delete

- **Deleting a note** asks first. It is deleted for good, as a tombstone so the deletion syncs.
- **Its reminders stay.** Their `noteId` link is cleared, so "From note" disappears.

## 8. Architecture

### 8.1 Data (migration v5)

- `note_categories`: `id`, `name` (nullable for an untouched default), `defaultKey` (e.g. `groceries`, null for user-made ones), `color` (palette token), `icon` (icon name), `position`, `createdAt`, `updatedAt`, `deletedAt`.
- `notes`:
  - `id`, `kind` (`text` | `checklist`), `title`, `body` (text), `items` (JSON `[{id, text, done}]`), `categoryId` (nullable), `pinned`, `archived`
  - `position` (My order; a sortable key so one move rewrites one row, e.g. fractional/lexical ranks, builder's choice)
  - `pinnedPosition`, `createdAt`, `updatedAt`, `deletedAt`
- `reminders` gets a nullable `noteId`.
- **Outbox:** `sync_outbox` only accepts `reminder` and `occurrence` (a CHECK constraint), so v5 adds no note triggers. Plan 10 rebuilds the outbox with the new kinds, adds the triggers and queues every existing note and category once. *(Builder's ruling while planning step 2.)*
- **Indexes** for the list queries: archived and position, archived and createdAt, categoryId.
- **Search** uses a LIKE over a normalized (lower-case, accent-stripped) search column kept up to date on write. FTS is not needed at this size.

### 8.2 Layers (MVVM + component rules)

- `src/domain/notes.ts`: pure rules:
  - type switch conversions
  - the prefill text for "Make reminder"
  - search normalization
  - sorting and sectioning
  - checklist reorder and tick rules
- `src/data/note-repository.ts` and `note-category-repository.ts`: all the SQL.
- `src/features/notes/`: Notes list, note screen and categories screen. Each screen gets a `…Container` and a pure view, plus view-model hooks.
- **Home:** a `PinnedNotesCard` (pure) plus its container. Header: the History and Settings buttons are removed.
- **Reminder detail:** a "From note" line.
- `src/app/`: the root `_layout.tsx` stays a native Stack. Its first screen is a `(tabs)` group, whose `_layout.tsx` uses NativeTabs with `index`, `notes`, `history` and `settings`. Every pushed screen and sheet (`reminder/new`, `reminder/[id]`, `reminder/[id]/edit`, `note/[id]`, `note/new`, `categories`) stays a **root** Stack screen, so it slides over the tabs and the bar is hidden naturally, without the `hidden` prop. Deep links and notification taps keep their current `reminder/[id]` paths. *(Designer's call, from the builder check.)*

### 8.3 Sync

- **Firestore:** add the `notes` and `noteCategories` collections under `users/{uid}`, and update `firestore.rules` and its emulator tests. The `items` field is validated as a list of at most 500 entries.
- **The sync engine and the remote store** gain both collections, and the reminder document gains `noteId`, with rules and tests updated to allow it. A `noteId` pointing at a note that doesn't exist (yet, or any more) reads as "no link", which covers a note deleted on another device before the reminder arrives.
- **Notes made before sync ships:** plan 10's migration rebuilds the outbox for the new kinds and queues every existing note and category once, so nothing created earlier is missed. The rules stay the same: last write wins by `updatedAt`, with tombstones.
- **Privacy:** add notes and categories to the "what the backup holds" lists in `site/privacy` (EN + EL) and in `store/privacy-answers.md`.
  - The App Store "Other User Content" answer is already **Yes**, so nothing changes in App Privacy.

### 8.4 Telemetry (no content)

- **Events:**
  - `note_created` {kind}
  - `note_pinned`
  - `note_archived`
  - `note_to_reminder`
  - `notes_reordered`
  - `category_created`
- No titles, text, names or ids.

## 9. Delivery (four plans, each ships a working app)

1. **Tabs:**
   - NativeTabs, with History and Settings moved into tabs.
   - Home's header buttons removed, and the + button repositioned.
   - All existing E2E flows updated and passing.
2. **Notes and categories:**
   - Migration v5, repositories.
   - The Notes list, note screen (text only) and categories screen.
   - My order with drag, sorting, filters, search, the tip card, archive and delete.
3. **Checklists, pins and links:**
   - checklist notes and the type switch
   - pins on Home
   - Make reminder, the From note line and the note's Reminders section
4. **Sync:** the Firestore collections, rules and tests, plus the privacy text updates.

## 10. Testing and performance (owner requirement)

- **Unit tests:**
  - domain rules
  - repositories (better-sqlite3), including migration v5 on a v4 database with data
  - sync mapping
  - the Firestore rules on the emulator
- **Render tests** for each pure view, and container tests.
- **E2E (Maestro), on the iPhone SE and iPhone 17 release builds:**
  - the existing suite, plus new flows: create a text note and a checklist, category CRUD, pin to Home, Make reminder and the link back, archive/unarchive, search, filter and sort.
  - **drag-and-drop**: drag a note from row 1 to row 5 and check the order shown; kill and relaunch the app and check the order persisted.
- **Performance, on an iPhone SE release build with ≥ 100 notes** (seeded: mixed text and checklist, several categories, some pinned):
  - Measure the Notes list scroll with the frame probe used for the 200-reminder test.
  - Pass if there are no blank rows and dropped frames stay at most 1% while flinging.
  - Do a drag-and-drop pass: long drags across the list with auto-scroll, checking the drop lands where released.
  - Report in `.superpowers/qa/perf-notes/report.md` with a table, the same as the reminders report.
- Typing in a long note (≥ 2000 characters) on the SE stays smooth, with no dropped keystrokes or lag while autosave runs.
- **Large text** (default, extra-extra-extra-large, accessibility-extra-large), dark mode and Greek screenshots of every new screen on the iPhone SE.

## 11. Calls made by the designer (owner, please glance)

1. Checklist items are stored inside the note, so simultaneous edits on two devices keep only the later one.
2. Pinned notes are their own section, with their own order. Dragging doesn't cross between pinned and unpinned.
3. Make reminder copies the note's text at that moment. It doesn't stay in sync.
4. Notes save automatically (debounced) with a Done button that closes the keyboard; no Save button (owner-approved). Empty notes are discarded.
5. Ticked checklist items move to the bottom.
6. Search ignores accents, so Greek works without typing τόνους.
7. Default category names follow the app language until the user renames them.
8. The Archived filter is a chip at the end of the filter row, not a separate screen.
9. Category colours come from a fixed set of about 12 that pass contrast. There is no free colour wheel.

## 12. Left to the builder

- The exact ranking scheme for `position`.
- The icon list and the swatch values, within the palette and contrast rules.
- The exact gap for the + button above the native tab bar, per platform.
- Whether the note editor is a pushed screen or a sheet.
  - Default: a pushed screen for an existing note, and the same screen for a new note.
- The exact copy, in EN and EL.
