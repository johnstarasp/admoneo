# Plan 8: Notes and categories Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Notes tab with text notes, user categories (colour plus icon, five defaults), pin to top, My-order drag, newest/oldest sort, a category/Archived filter, accent-insensitive search, archive, delete and the one-time long-press tip. Prove it smooth with ≥ 100 notes on an iPhone SE release build.

**Architecture:**
- **Storage:** SQLite migration v5 adds `note_categories`, `notes` and `reminders.note_id`. Repositories hold the SQL. A `NoteService` does the writes and calls `notifyChanged()`.
- **Screens:** the Notes tab, the note editor and the Categories screen follow the project's Container → pure View rule, and read through `useLiveQuery`.
- **Rendering:** pure ordering, search and position maths live in `src/domain/notes.ts`. The My order view uses `react-native-reorderable-list`; the date sorts use FlashList.
- **Out of scope:**
  - checklists, pins on Home, Make reminder and the From note link: plan 9
  - sync: plan 10

**Tech Stack:** Expo SDK 58, RN 0.88, expo-sqlite, expo-router (NativeTabs from plan 7), FlashList, react-native-reorderable-list (new), Reanimated 4.7, Gesture Handler 3.3, i18next, Jest + better-sqlite3, Maestro.

**Spec:** `docs/superpowers/specs/2026-12-09-notes-and-tabs-design.md`: §7.2, §7.3 (text only), §7.6, §7.7, §7.8, §8.1, §8.2, §10.

## Global Constraints

- **Component rules** (AGENTS.md):
  - constants in `constants.ts`
  - one component per file
  - arrow functions; `memo` components get a `displayName`
  - pure views, with logic in `…Container` or view-model hooks
  - views may only read theme, translations, insets and text scale
- **Native folders and packages:** never edit `ios/` or `android/`. Add the package only with `npx expo install react-native-reorderable-list`.
- **Strings:** every user-facing string goes in `en.json` **and** `el.json`. Copy is the builder's, short and plain.
- **No user content in analytics:** no note titles, text, category names or ids. Events: `note_created {kind}`, `note_pinned`, `note_archived`, `notes_reordered`, `category_created`.
- **Limits:**

  | Field | Limit |
  |---|---|
  | Category name | ≤ 30 chars, unique ignoring case and accents |
  | Note title | ≤ 200 chars |
  | Note body | ≤ 10 000 chars |

- **Default categories** (fixed ids, colour token, icon):

  | Category | Fixed id | Colour token | Icon |
  |---|---|---|---|
  | General | `default-general` | `grey` | note |
  | Groceries | `default-groceries` | `green` | cart |
  | Personal | `default-personal` | `blue` | person |
  | Work | `default-work` | `orange` | briefcase |
  | Ideas | `default-ideas` | `yellow` | lightbulb |

  - They're seeded once, only if the id never existed locally (a tombstone counts).
  - `name` is NULL until renamed, and the display name then follows the app language.
- **Category colours:** 12 tokens, each with light/dark values: `grey`, `red`, `orange`, `yellow`, `green`, `teal`, `blue`, `indigo`, `purple`, `pink`, `brown`, `slate`. Each must pass 4.5:1 for its use against `colors.card` in both schemes. The existing contrast helper tests it.
- **Autosave:** 500 ms after the last keystroke, and immediately on leaving the screen or on app background. Never per keystroke. An empty note (no title, empty body) is deleted on leaving.
- **Performance target, iPhone SE release build, ≥ 100 notes:**
  - no blank rows while flinging
  - ≤ 1% dropped frames, measured with the JS rAF frame probe used for the 200-reminder test (`.superpowers/qa/perf-200/report.md` describes it)
  - a drag drops where released and persists across a relaunch
  - typing in a 2000-character note shows no lag
- **Simulators:** iPhone SE `1D098B07-7602-49C6-A41E-9177E3CA2E5B`, iPhone 17 `B6B087EC-45E4-4198-9254-2E11F5441E1F`. Android emulator `emulator-5554` (A15_Pixel8).
- **Commits:** no AI attribution lines.

## Rulings made while planning (deviations from the spec, with reasons)

1. **No sync outbox triggers for notes in v5.**
   - `sync_outbox` has `CHECK(kind IN ('reminder','occurrence'))`, so a note trigger would make every note write fail.
   - Plan 10 rebuilds the outbox with the new kinds and queues every existing note and category once. Nothing made in between is lost (spec §8.3 already requires that one-time queueing).
2. **The long-press menu is the app's existing native action sheet pattern** (`ActionSheetIOS` on iOS, a native alert with buttons on Android, as in `features/shared/delete-prompts.ts`), not a context-menu library. No new native dependency, and it's consistent with the rest of the app.
3. **Positions are REAL numbers** (the midpoint between neighbours). When a gap drops below `1e-6`, that list section is renumbered (1, 2, 3, …) in one transaction.
4. **The + button on Notes creates a text note directly.** The Text/Checklist choice arrives with checklists in plan 9.
5. **Pin works inside Notes** (its own section, max unlimited). Pinned notes on Home are plan 9.

## Review Focus

1. **A note typed and then left immediately** (back within 500 ms, or app backgrounded) keeps the text. (Task 6 test.)
2. **Greek search without accents** ("καφες" finds "Καφές") and with mixed case. (Task 1 test.)
3. **Deleting a category that has notes** moves them to No category; none are lost or hidden. (Task 3 test.)
4. **A drag in a filtered view** (one category) keeps the relative order of notes that were hidden by the filter. (Task 1 and Task 5 tests.)
5. **The migration from v4 with existing reminders** keeps every reminder and occurrence untouched. (Task 2 test.)

---

### Task 1: Domain rules for notes

**Files:**
- Create: `src/domain/notes.ts`
- Test: `src/domain/__tests__/notes.test.ts`

**Interfaces:**
- Produces:
  - **Types:**
    - `NoteKind = 'text' | 'checklist'`
    - `ChecklistItem = { id: string; text: string; done: boolean }`
    - `Note = { id; kind; title: string; body: string; items: ChecklistItem[]; categoryId: string | null; pinned: boolean; archived: boolean; position: number; pinnedPosition: number | null; createdAt; updatedAt; deletedAt: number | null }`
    - `NoteCategory = { id; name: string | null; defaultKey: DefaultCategoryKey | null; color: CategoryColor; icon: CategoryIcon; position: number; createdAt; updatedAt; deletedAt }`
    - `NotesSort = 'manual' | 'newest' | 'oldest'`
    - `NotesFilter = { kind: 'all' } | { kind: 'category'; id: string } | { kind: 'none' } | { kind: 'archived' }`
  - **Functions:**
    - `normalizeForSearch(text: string): string`: lower-case, strip combining marks (NFD), Greek final sigma `ς` → `σ`.
    - `searchTextOf(note: Pick<Note,'title'|'body'|'items'>): string`: the normalized title + body + item texts.
    - `arrangeNotes(notes: Note[], opts: { sort: NotesSort; filter: NotesFilter; query: string; validCategoryIds: ReadonlySet<string> }): { pinned: Note[]; rest: Note[] }`
    - `positionBetween(before: number | null, after: number | null): number`
    - `needsRenumber(positions: number[]): boolean`
    - `displayTitle(note: Pick<Note,'title'|'body'|'items'>): string`
    - `previewLine(note): string`
    - `categoryDisplayName(c: NoteCategory, t: TFunction): string`

- [ ] **Step 1: Write the failing tests.** Cover:
  - **`normalizeForSearch`:** `'Καφές'`, `'ΚΑΦΕΣ'` and `'καφες'` all give the same string; `'Crème'` gives `'creme'`.
  - **`arrangeNotes`:**
    - archived notes appear only under `{kind:'archived'}`, and never in `pinned` there
    - `{kind:'none'}` includes notes whose `categoryId` is null **or** not in `validCategoryIds`
    - `pinned` is sorted by `pinnedPosition`; `rest` follows the sort (`manual` by `position`, `newest` by `createdAt` desc, `oldest` asc, with `id` as the tie-breaker)
    - `query` matches any word prefix in the normalized title, body or items, and applies on top of the filter
  - **`positionBetween`:** `(null, null)` is 1; `(null, 5)` is 4; `(5, null)` is 6; `(1, 2)` is 1.5.
  - **`needsRenumber`:** `[1, 1 + 5e-7]` is true; `[1, 2]` is false.
  - **`displayTitle`:** the title if non-blank, else the first non-blank body line, else the first item text, else `''`.

- [ ] **Step 2: Run them and see them fail.** Run `npx jest src/domain/__tests__/notes.test.ts`. Expect FAIL (module missing).

- [ ] **Step 3: Implement it.** No React or Expo imports in this module except `type TFunction` from i18next.

- [ ] **Step 4: Run them and see them pass.** Same command. Expect PASS.

- [ ] **Step 5: Commit.** `git commit -m "feat(notes): domain rules for ordering, search and positions"`

### Task 2: Migration v5 and repositories

**Files:**
- Modify: `src/data/db/migrations.ts` (`LATEST_VERSION = 5`, `V5`)
- Create: `src/data/note-repository.ts`, `src/data/note-category-repository.ts`
- Test: `src/data/__tests__/notes-repository.test.ts` (uses `@test/support/node-db`)

**Interfaces:**
- Consumes: the Task 1 types and `searchTextOf`.
- Produces:
  - `NoteRepository`:
    - `listAll(): Promise<Note[]>` (non-deleted, archived included)
    - `get(id)`
    - `upsert(note: Note)`, which also writes the `search_text` column
    - `tombstone(id, now)`
    - `renumber(ids: string[], field: 'position' | 'pinnedPosition', now)`
    - `clearCategory(categoryId, now)`, which sets `category_id = NULL` and `updated_at = now` on its notes
    - `maxPosition(): Promise<number | null>`
  - `NoteCategoryRepository`:
    - `listAll()` (non-deleted, by position)
    - `get(id)`
    - `upsert(c)`
    - `tombstone(id, now)`
    - `everExisted(id): Promise<boolean>` (tombstones count)
    - `seedDefaults(now): Promise<number>` (returns how many were inserted)
- **V5 SQL:**
  - `CREATE TABLE note_categories (id TEXT PRIMARY KEY NOT NULL, name TEXT, default_key TEXT, color TEXT NOT NULL, icon TEXT NOT NULL, position REAL NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER)`
  - `CREATE TABLE notes (id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('text','checklist')), title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', items_json TEXT NOT NULL DEFAULT '[]', category_id TEXT, pinned INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0, position REAL NOT NULL, pinned_position REAL, search_text TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER)`
  - `CREATE INDEX notes_list ON notes(deleted_at, archived, position)`
  - `CREATE INDEX notes_created ON notes(deleted_at, archived, created_at)`
  - `CREATE INDEX notes_category ON notes(category_id)`
  - `ALTER TABLE reminders ADD COLUMN note_id TEXT`
  - No outbox triggers (Ruling 1).

- [ ] **Step 1: Write the failing tests.**
  - Migrating a v4 database holding 2 reminders and 3 occurrences gives `user_version` 5 with every row unchanged.
  - `upsert`/`get` round-trips a note, with `items` as an array.
  - `listAll` excludes tombstones.
  - `clearCategory` nulls the category on exactly that category's notes and bumps `updated_at`.
  - `seedDefaults` inserts 5 the first time and 0 the second time. After `tombstone('default-work')` and another `seedDefaults`, `default-work` is still deleted.
  - `renumber` writes 1..n in the given order.

- [ ] **Step 2: Run them and see them fail.** Run `npx jest src/data/__tests__/notes-repository.test.ts`. Expect FAIL.

- [ ] **Step 3: Implement V5 and both repositories.** Follow `reminder-repository.ts` (row type → `fromRow`).

- [ ] **Step 4: Run the checks.** Run `npx jest src/data && npx tsc --noEmit`. Expect PASS.

- [ ] **Step 5: Commit.** `git commit -m "feat(notes): migration v5 and note/category repositories"`

### Task 3: NoteService, wired into the app services

**Files:**
- Create: `src/services/note-service.ts`
- Modify: `src/services/app-services.tsx` (`Services.notes: NoteService`; call `seedDefaults` once after migrate, inside the existing ready flow)
- Test: `src/services/__tests__/note-service.test.ts`

**Interfaces:**
- Consumes: the Task 2 repositories and the Task 1 domain.
- Produces:
  - `NoteService` (every write is serialized like ReminderService, calls `notifyChanged()`, and stamps `updatedAt` = clock):
    - `create(kind: NoteKind): Promise<Note>`: puts the note at the top of My order, with position `positionBetween(null, firstPosition)`
    - `save(id, patch: Partial<Pick<Note,'title'|'body'|'categoryId'>>)`
    - `deleteIfEmpty(id): Promise<boolean>`
    - `pin(id, pinned: boolean)`: pinning puts the note at the end of the pinned order; unpinning clears `pinnedPosition`
    - `archive(id, archived: boolean)`: archiving also unpins; `position` is kept
    - `remove(id)`
    - `move(id, section: 'pinned' | 'rest', beforeId: string | null, afterId: string | null)`: renumbers the section when `needsRenumber`
    - `listNotes()`
    - `listCategories()`
  - Category methods:
    - `createCategory({ name, color, icon })`: at the end of the order
    - `updateCategory(id, patch)`: renaming a default sets `name`
    - `moveCategory(id, beforeId, afterId)`
    - `deleteCategory(id)`: one transaction, a tombstone plus `clearCategory`
    - `categoryNameTaken(name, exceptId?)`: compared after `normalizeForSearch`, against display names in the current language
  - `seedDefaults()`

- [ ] **Step 1: Write the failing tests.** Use node-db, a fake clock and a `notifyChanged` spy.
  - `create` puts the new note first in manual order.
  - `move` between two notes lands between them, and after 30 inserts at the same spot a renumber happens so the positions stay distinct.
  - `archive(true)` unpins, keeps `position`, and `archive(false)` restores the same order.
  - `deleteCategory` leaves its notes with `categoryId` null, and `listNotes` returns all of them.
  - `deleteIfEmpty` removes a blank note and keeps one with only a title.
  - `categoryNameTaken('groceries')` is true while the default Groceries exists (English), and `'ψώνια'` is checked against the Greek display name.
  - Every write calls `notifyChanged` once.

- [ ] **Step 2: Run them and see them fail.** Run `npx jest src/services/__tests__/note-service.test.ts`. Expect FAIL.

- [ ] **Step 3: Implement it.** Add `notes` to `Services`, created in the same `useMemo`. Extend the test mocks of `useServices` only where a test needs `notes`.

- [ ] **Step 4: Run the checks.** Run `npx jest && npx tsc --noEmit && npx expo lint`. Expect PASS.

- [ ] **Step 5: Commit.** `git commit -m "feat(notes): note service with ordering, archive and categories"`

### Task 4: Category colours and icons

**Files:**
- Create:
  - `src/theme/category-colors.ts`
  - `src/features/notes/constants.ts` (`CATEGORY_ICONS`: about 40 names, each an `IconSpec` with an SF Symbol and a Material Symbol; `DEFAULT_CATEGORIES`)
- Modify: `src/components/icons.ts` (add the icons used by the Notes UI: note, pin, archive, tag, drag-handle, sort, plus the category icons)
- Test: `src/theme/__tests__/category-colors.test.ts`

**Interfaces:**
- Produces:
  - `CATEGORY_COLORS: Record<CategoryColor, { light: string; dark: string }>`
  - `categoryColor(token, scheme): string`
  - `CategoryColor` and `CategoryIcon` are re-exported for the domain types: the domain imports the *types* only, and the union literals live in `src/domain/notes.ts`.

- [ ] **Step 1: Write the failing test.** Every token's colour has a contrast of at least 4.5 against `colors.card` (light and dark) using `src/theme/contrast.ts`. All 12 tokens exist.
- [ ] **Step 2: Run it and see it fail.**
- [ ] **Step 3: Pick the values to pass, and the icon list.** Every SF Symbol name must type-check against `SFSymbol` and every Android name against `AndroidSymbol`.
- [ ] **Step 4: Run the checks.** Run `npx jest src/theme && npx tsc --noEmit`. Expect PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(notes): category colours and icons"`

### Task 5: The Notes tab: list, sort, filter, search, tip, long-press

**Files:**
- Create:
  - `src/app/(tabs)/notes/_layout.tsx` (`TabStack titleKey="screens.notes"`)
  - `src/app/(tabs)/notes/index.tsx`
  - `src/features/notes/NotesScreenContainer.tsx`, `NotesScreen.tsx`, `NotesScreen.styles.ts`
  - `use-notes-view-model.ts`, `notes-navigation.ts`, `note-actions.ts` (the action sheet)
  - `components/` (each Container/View pair as needed): NoteRow, FilterChips, SortMenuButton, NotesTipCard, NotesEmptyState, AddNoteButton (reuse the home AddButton look)
- Modify:
  - `src/navigation/constants.ts` (TABS: insert `notes` second: SF `note.text`, Material `sticky_note_2`, label `tabs.notes`)
  - `src/data/settings.ts` (`notesSort: NotesSort` default `'manual'`; `notesTipDismissed: boolean` default false, validated like the other fields)
  - the locales
  - `test/support/app-routes.tsx` (notes routes)
  - `src/services/analytics.ts` `screenNameFor` (`/notes` → `'notes'`)
- Install: `npx expo install react-native-reorderable-list`
- Test:
  - `src/features/notes/__tests__/NotesScreen.test.tsx` (pure view)
  - `use-notes-view-model.test.ts`
  - app-level: the Notes tab exists, `/notes` is tracked as `notes`

**Interfaces:**
- Consumes: `NoteService` (Task 3), `arrangeNotes` (Task 1), colours and icons (Task 4).
- Produces:
  - `useNotesViewModel(): { pinned: Note[]; rest: Note[]; categories: NoteCategory[]; sort; setSort; filter; setFilter; query; setQuery; showTip; dismissTip; isEmpty; canDrag: boolean; onMove(section, fromIndex, toIndex); openNote(id); addNote(); onLongPress(note) }`
  - `canDrag = sort === 'manual' && query === ''`.
  - `onMove` translates list indexes into `beforeId`/`afterId` **within the full section order** (Review Focus 4). Hidden notes keep their relative order.

- [ ] **Step 1: Write the failing tests.**
  - **View model:**
    - the default sort is manual and drag is on
    - typing a query turns drag off
    - choosing Newest sorts by `createdAt` desc
    - the Archived filter shows only archived notes
    - `dismissTip` persists
    - the tip shows only once at least one note exists and it isn't dismissed
    - with the Work filter active, moving the 2nd visible note to 1st calls `move` with ids taken from the full order
  - **Pure view:** renders the pinned section header only when `pinned` is non-empty; each row shows the category colour bar and icon; the empty state shows when `isEmpty`.
  - **App:** four tabs in the order Home, Notes, History, Settings; `/notes` is tracked as `notes`.

- [ ] **Step 2: Run them and see them fail.**

- [ ] **Step 3: Implement it.**
  - The **My order list** renders with `ReorderableList` (drag handle on the right, long-press the handle to drag). Other sorts render with FlashList, using `keyExtractor` and `getItemType`.
  - **Header right:** a sort button opens a native action sheet (My order / Newest first / Oldest first).
  - **Search:** a search field above the chips, using the same search-field look as History, wired to `setQuery`.
  - **Filter chips:** All, each category (icon plus name), No category (only when some note has none), Archived, and ✎ Edit categories (pushes `/categories`).
  - **Long-press a row:** opens the action sheet (Pin/Unpin, Archive/Unarchive, Delete, Cancel). Delete confirms first.
  - **Tip card:** at the top: "Press and hold a note to pin, archive or delete it." (EN/EL) with **Got it**.
  - **The + button:** calls `addNote()` → `service.create('text')` → `router.push('/note/[id]')`.

- [ ] **Step 4: Run the checks.** Run `npx jest && npx tsc --noEmit && npx expo lint`. Expect PASS.

- [ ] **Step 5: Commit.** `git commit -m "feat(notes): Notes tab with order, sort, filter, search and tip"`

### Task 6: The note editor (text)

**Files:**
- Create:
  - `src/app/note/[id].tsx` (root stack, pushed)
  - `src/features/notes/NoteScreenContainer.tsx`, `NoteScreen.tsx`, `NoteScreen.styles.ts`
  - `use-note-view-model.ts`, `use-autosave.ts`
  - `components/CategoryPicker(.tsx|Container.tsx)`, `components/NoteActions.tsx`
- Modify: `src/navigation/AppStack.tsx` (`note/[id]` screen), `stack-titles.ts` (title `screens.note`), the locales
- Test: `use-autosave.test.ts` (fake timers), `use-note-view-model.test.ts`, `NoteScreen.test.tsx`

**Interfaces:**
- Consumes: `NoteService.save`, `deleteIfEmpty`, `pin`, `archive` and `remove`; the categories list.
- Produces: `useAutosave(value, save: (v) => Promise<void>, delayMs = 500): { flush(): Promise<void> }`. It saves 500 ms after the last change and on `flush()`. The container calls `flush` on blur, on `beforeRemove` and when AppState goes to `background`.

- [ ] **Step 1: Write the failing tests.**
  - **Autosave:**
    - 5 rapid changes give exactly 1 save after 500 ms with the last value
    - `flush()` before 500 ms saves at once, and no second save follows
    - a background event triggers a flush
  - **View model:**
    - leaving a brand-new note with no title and no body calls `deleteIfEmpty`
    - Archive from the editor pops back
    - Delete asks first
  - **Pure view:** the Done button shows only when `keyboardVisible`; the category row shows the chosen category's colour, icon and name, or "No category".

- [ ] **Step 2: Run them and see them fail.**

- [ ] **Step 3: Implement it.**
  - **Fields:** a title input (one line, headline style) above a multiline body (body style, grows). New notes get title focus.
  - **Category row:** opens a sheet-like list of categories plus "No category" (native action sheet is acceptable).
  - **Header:** the right side shows Done while the keyboard is up (it dismisses the keyboard).
  - **Bottom action row:** Pin, Archive and Delete buttons, so the actions never depend on long-press.

- [ ] **Step 4: Run the checks.** Run `npx jest && npx tsc --noEmit && npx expo lint`. Expect PASS.

- [ ] **Step 5: Commit.** `git commit -m "feat(notes): note editor with autosave and actions"`

### Task 7: The Categories screen

**Files:**
- Create:
  - `src/app/categories.tsx` (root stack, pushed)
  - `src/features/notes/categories/` (CategoriesScreenContainer/View, `use-categories-view-model.ts`, CategoryEditorContainer/View presented as a modal sheet with name, colour swatches and icon grid)
- Modify: AppStack, stack-titles, the locales
- Test: `use-categories-view-model.test.ts`, `CategoryEditor.test.tsx`

- [ ] **Step 1: Write the failing tests.**
  - Adding a category with a duplicate name (case and accent insensitive) shows an error and doesn't save.
  - Renaming a default keeps its id.
  - Delete confirms, with the "moved to No category" message.
  - Drag reorder calls `moveCategory`.
  - Swatches and icons are radio groups with accessibility labels.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement it.** Use ReorderableList for the order. The editor saves on its Save button: this is a form, so a Save button is right here.
- [ ] **Step 4: Run the checks.** Run `npx jest && npx tsc --noEmit && npx expo lint`. Expect PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(notes): categories screen with colours, icons and order"`

### Task 8: E2E flows, the 100-note performance test, large text, Android

**Files:**
- Create:
  - `.maestro/e2e/10-notes.yaml`: create, type, autosave and relaunch, category pick, pin, search with no accents, filter, sort, archive/unarchive, delete
  - `.maestro/e2e/11-categories.yaml`: add, duplicate error, rename default, recolour, delete with notes
  - `.maestro/perf/seed-notes.yaml`: 120 notes across categories, 10 pinned
  - `.maestro/perf/notes-drag.yaml`
- Modify: `.maestro/e2e/suite.sh` (add 10, 11), `09-tabs.yaml` (Notes tab tap)
- Report: `.superpowers/qa/perf-notes/report.md`

- [ ] **Step 1: Write the flows.** Run 01–11 on the SE and iPhone 17 release builds: every line `rc=0`.
- [ ] **Step 2: Seed 120 notes on the SE.**
  - Measure the fling scroll with the frame probe in My order and in Newest.
  - Do 5 long drags (row 2 → row 15, with auto-scroll) and check each drop with a screenshot. Relaunch and check the order persisted.
  - Type 2000 characters into one note and check the typed text matches.
- [ ] **Step 3: Write `report.md`** with tables. Targets per the Global Constraints. Fix and re-measure anything that misses.
- [ ] **Step 4: Screenshots.**
  - The Notes tab, editor and categories on the SE at `large` and `accessibility-extra-large`, light and dark, EN and EL. Read them all.
  - The Android release APK on `emulator-5554`: the Notes tab, editor and a drag, plus the tab bar and the + button position.
- [ ] **Step 5: Commit.** `git commit -m "test(notes): e2e, 120-note performance and drag checks"`
