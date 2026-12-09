# Notes polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Polish the Notes tab:
- several filters can be active at once, picked from one filter button and a sheet
- a new note is saved only when the user presses Save (+ always makes a text note)
- the coloured dot is removed from category rows
- more space under the filter

**Architecture:**
- `NotesFilter` becomes a set: `{ categoryIds, noCategory, archived }`.
- A pure `FilterButton` and a Modal-based `FilterSheet` replace `FilterChips`. They follow the existing `CategoryPicker` Modal pattern, which works on iOS and Android and at large text.
- The note editor's view model gains a "new" mode. In that mode the note lives only in memory until `saveNew()` calls a new `NoteService.createWith`. Existing notes keep autosave unchanged.

**Tech Stack:** Expo SDK 58, expo-router 58 (typed routes), React Native 0.88, expo-sqlite, Jest + RNTL, Maestro.

**Spec:** `docs/superpowers/specs/2026-12-09-notes-polish-design.md`

## Global Constraints
- AGENTS.md component rules:
  - constants live in `constants.ts` or styles files, never in a component file
  - one component per file
  - arrow functions only
  - every memo component has a `displayName`
  - views are pure; logic lives in a Container or a view-model hook
  - pure views are tested with props only
- Every user-visible string is in `src/i18n/locales/en.json` and `el.json`. Greek is natural, not literal.
- Never edit `ios/` or `android/`. No new dependencies.
- Analytics and telemetry never carry titles, notes, ids, uid or category names.
- Commits carry no attribution lines of any kind: no Co-Authored-By, no Claude-Session, no "Generated with".
- Run `npx jest`, `npx tsc --noEmit` and `npx expo lint` before declaring a task done.
- Large text: every new screen works at accessibility-extra-large on the iPhone SE (375 pt). Words must not break mid-word and buttons must stay reachable.
- Ruling P1: the spec says the filter sheet is "an expo-router form-sheet route". The plan uses an in-screen `Modal` instead, like `CategoryPicker`, because the list behind must update live while the sheet is open and the sheet needs the screen's filter state. Same look on both platforms.

## Review Focus
1. **A ticked category is deleted while ticked:** its id is dropped from the filter and the list doesn't go blank. Task 1 tests `prunedFilter`.
2. **Archived plus categories:** only archived notes in those categories show, never active ones. Task 1 tests it.
3. **Back or swipe-down on a new note:**
   - with something typed: the discard prompt appears and nothing is saved
   - empty: it closes silently and no row is ever written
   - Task 4 tests both.
4. **Convert a new, unsaved note to a checklist and back:** the conversion happens in memory and writes nothing to the database. Save then stores the converted kind. Task 4 tests it.
5. **Accessibility-extra-large text with 8 or more categories:** the sheet scrolls, and Done stays reachable. Task 2 checks it with a screenshot.

---

### Task 1: Domain: filters can combine

**Files:**
- Modify: `src/domain/notes.ts`
  - `NotesFilter`, currently around lines 58-62
  - `matchesFilter`, currently around lines 83-94
  - `arrangeNotes`
- Test: `src/domain/__tests__/notes.test.ts`

**Interfaces:**
- Produces:
  - `export type NotesFilter = { categoryIds: string[]; noCategory: boolean; archived: boolean }`
  - `export const ALL_NOTES: NotesFilter` (empty list, both flags false)
  - `export const isAllNotes(f: NotesFilter): boolean`
  - `export const toggleCategory(f: NotesFilter, id: string): NotesFilter`
  - `export const toggleNoCategory(f: NotesFilter): NotesFilter`
  - `export const toggleArchived(f: NotesFilter): NotesFilter`
  - `export const prunedFilter(f: NotesFilter, validIds: ReadonlySet<string>): NotesFilter`: drops category ids that are no longer valid
  - `export const categoryForNewNote(f: NotesFilter): string | null`: the id when exactly one category is ticked and `noCategory` is false, otherwise null
  - `arrangeNotes` keeps its signature with the new filter type.

- [ ] **Step 1: Write failing tests** under `describe('combined filters')`, all through `arrangeNotes`:
  - `ALL_NOTES` shows every non-archived, non-deleted note.
  - `{categoryIds:['c1','c2']}` shows the notes in c1 or c2, and none from c3 or with no category.
  - `{categoryIds:['c1'], noCategory:true}` shows c1 notes plus notes with null or invalid categories.
  - `{archived:true}` alone shows every archived note and no active ones.
  - `{categoryIds:['c1'], archived:true}` shows only archived notes in c1.
  - Toggles add and remove ids without duplicates. `toggleCategory` twice returns the original.
  - `prunedFilter({categoryIds:['gone','c1']}, new Set(['c1']))` returns `categoryIds:['c1']`.
  - `categoryForNewNote`:
    - `{categoryIds:['c1']}` → `'c1'`
    - two ids → null
    - `{categoryIds:['c1'], noCategory:true}` → null
    - `ALL_NOTES` → null
  - Update the existing filter tests that use the old `{kind:…}` shape to the new shape. Keep what they assert.
- [ ] **Step 2: Run them to see them fail.** Run: `npx jest src/domain/__tests__/notes.test.ts`. Expected: FAIL with type errors or missing exports.
- [ ] **Step 3: Implement** in `src/domain/notes.ts`.
  - `matchesFilter`:
    - Archived notes match only when `archived` is true. Active notes match only when it is false.
    - Then, if no category is ticked and `noCategory` is false, every note passes. Otherwise a note passes if its category is in `categoryIds`, or if `noCategory` is true and the note's category is null or invalid.
- [ ] **Step 4: Fix the compile errors in callers** with the smallest change that keeps today's behaviour (`npx tsc --noEmit`): `use-notes-view-model.ts`, `FilterChips` (removed in Task 2; keep it compiling for now) and the tests. Run `npx jest`. Expected: all pass.
- [ ] **Step 5: Commit:** `feat(notes): notes filter can combine categories, no category and archived`

### Task 2: Filter button and sheet replace the chips

**Files:**
- Create:
  - `src/features/notes/components/FilterButton.tsx` and `.styles.ts` (pure)
  - `src/features/notes/components/FilterSheet.tsx` and `.styles.ts` (pure, Modal)
  - `src/features/notes/components/FilterOption.tsx` and `.styles.ts` (pure row)
  - `src/features/notes/filter-label.ts` (pure label builder)
- Modify:
  - `src/features/notes/components/NotesListHeader.tsx` (and its styles)
  - `src/features/notes/use-notes-view-model.ts`
  - `src/features/notes/NotesScreen.tsx` and `NotesScreenContainer.tsx`
  - `src/features/notes/constants.ts`
  - en/el locales
- Delete: `FilterChips.tsx`, `FilterChip.tsx` and their styles and tests, once nothing imports them.
- Test:
  - `src/features/notes/__tests__/FilterSheet.test.tsx`
  - `FilterButton.test.tsx`
  - `filter-label.test.ts`
  - the existing `use-notes-view-model` test

**Interfaces:**
- Consumes: everything Task 1 produces.
- Produces:
  - **View model, added:**
    - `filterSheetOpen: boolean`
    - `openFilterSheet(): void`
    - `closeFilterSheet(): void`
    - `toggleFilterCategory(id: string): void`
    - `toggleFilterNoCategory(): void`
    - `toggleFilterArchived(): void`
    - `clearFilter(): void`
    - `newNoteCategoryId: string | null`, equal to `categoryForNewNote(filter)`, for Task 4.
  - **View model, removed:** `setFilter`.
  - **Label:** `filterLabel(filter, categories, t): { text: string; icon?: IconName; color?: CategoryColor }`.

- [ ] **Step 1: Failing tests:**
  - `filterLabel` returns:
    - `ALL_NOTES` → t('notes.filterAll'), whose text becomes "All notes" / "Όλες οι σημειώσεις"
    - one category → its name with its icon and colour
    - only noCategory → t('notes.filterNone') (this key exists)
    - only archived → t('notes.filterArchived') with the archive icon (this key exists). Replace the existing `notes.filterAll` ("All") with "All notes" / "Όλες οι σημειώσεις" instead of adding `notes.filter.all`.
    - two filters → "Groceries, Work". Archived and No category count as filters and use their labels.
    - three or more → t('notes.filter.count', {count: 3}): "3 filters" / "3 φίλτρα"
  - `FilterSheet` (props only):
    - renders All notes, each category, No category (only when `showNoCategory`), Archived, and Edit categories
    - ticked rows have `accessibilityState.checked === true`
    - pressing a category calls `onToggleCategory(id)`, and the sheet stays open
    - pressing All notes calls `onClear`; Done calls `onClose`; Edit categories calls `onEditCategories`
    - rows have accessibilityRole `checkbox`
  - `FilterButton`: shows the label text plus a chevron. Pressing it calls `onPress`. Its accessibilityLabel is "Filter: <label>" / "Φίλτρο: <label>".
  - View model:
    - toggling two categories filters the list to both
    - a ticked category that gets deleted is pruned (uses `prunedFilter`)
    - `newNoteCategoryId` follows `categoryForNewNote`
- [ ] **Step 2: Run them to see them fail.** Run `npx jest src/features/notes`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The sheet copies `CategoryPicker`'s Modal: an iOS pageSheet, full screen on Android, a header with the title t('notes.filter.title') ("Filter" / "Φίλτρο") and a Done button, and a FlatList of rows.
  - Edit categories closes the sheet, then navigates.
  - `NotesListHeader` renders `FilterButton` where `FilterChips` was.
  - Spacing: add the constant `FILTER_LIST_GAP = space.md` in `constants.ts`, used as the header's bottom margin.
  - `canDrag` stays false while archived is ticked.
- [ ] **Step 4: Run `npx jest`, `npx tsc --noEmit` and `npx expo lint`.** Expected: clean.
- [ ] **Step 5: Commit:** `feat(notes): one filter button opens a sheet where several filters can be ticked`

### Task 3: Category rows without the dot

**Files:**
- Modify:
  - `src/features/notes/categories/CategoryListRow.tsx` and `.styles.ts`
  - `src/features/notes/components/CategoryRow.tsx` and `.styles.ts` (the editor's category line, which has the same dot)
  - remove `LIST_DOT_SIZE` / `CATEGORY_DOT_SIZE` if they become unused
- Test:
  - `src/features/notes/categories/__tests__/CategoryListRow.test.tsx`
  - the existing CategoryRow test, if there is one; otherwise create `src/features/notes/__tests__/CategoryRow.test.tsx`

- [ ] **Step 1: Failing tests:**
  - CategoryListRow renders no element with testID `category-dot`. Add that testID to the dot first, so the test fails for the right reason.
  - The icon gets the category colour.
  - The icon and name share one row with `alignItems: 'center'`.
  - CategoryRow no longer renders `note-category-dot`.
- [ ] **Step 2: Run them to see them fail.**
- [ ] **Step 3: Remove the dots.**
  - Centre the icon vertically against the first line of the name. At large text the layout stacks; there the icon sits on the name's line, not above it.
- [ ] **Step 4: Run jest, tsc and lint.** Expected: clean.
- [ ] **Step 5: Commit:** `fix(notes): category rows drop the colour dot and line the icon up with the name`

### Task 4: A new note is saved only with Save

**Files:**
- Modify:
  - `src/services/note-service.ts` (add `createWith`)
  - `src/features/notes/use-note-view-model.ts` (new mode)
  - `src/features/notes/NoteScreenContainer.tsx` and `NoteScreen.tsx`
  - `src/features/notes/components/NoteHeader.tsx` (Cancel and Save)
  - `src/features/notes/notes-navigation.ts`
  - `src/features/notes/use-notes-view-model.ts` (+ goes straight to a new note; the chooser is removed)
  - `src/features/notes/note-actions.ts` (remove `showNewNoteChooser`, add `confirmDiscardNewNote`)
  - en/el locales
- Create:
  - `src/app/note/new.tsx` (the static route wins over `[id]`)
  - `src/features/notes/components/SaveHeaderButton.tsx` and `.styles.ts`, if `DoneHeaderButton` can't be reused with a label and a disabled state
- Test:
  - `src/services/__tests__/note-service.test.ts`
  - `src/features/notes/__tests__/use-note-view-model.test.ts`
  - `NoteScreenContainer.test.tsx`
  - `use-notes-view-model.test.ts`

**Interfaces:**
- Consumes: `newNoteCategoryId` from Task 2.
- Produces:
  - **Service:** `NoteService.createWith(input: { kind: NoteKind; title: string; body: string; items: ChecklistItem[]; categoryId: string | null }): Promise<Note>`. It writes once, at the top of My order, like `create`.
  - **View model:**
    - `useNoteViewModel(source: { mode: 'existing'; id: string } | { mode: 'new'; categoryId: string | null })`
    - adds `isNewNote: boolean`, `canSave: boolean` and `saveNew(): Promise<void>`
  - **Navigation:** `openNewNote(categoryId: string | null)` pushes `/note/new` with a `categoryId` param.
  - **Analytics:** `note_created { kind }` fires in `saveNew` only, never when the screen opens.

- [ ] **Step 1: Failing tests:**
  - **Service:** `createWith` stores the title, body, items, kind and category in one upsert. The note is placed first in My order.
  - **View model, new mode:**
    - Nothing is written to the database while typing. Assert this through the service spy or the repository.
    - `canSave` is false for an empty draft and true after typing a title.
    - `saveNew()` calls `createWith` once with the draft and the given categoryId, then navigates back. A double tap creates once.
    - `switchKind()` in new mode converts in memory: text → checklist via `textToItems`, back via `itemsToText`. It calls no service method. If `textToItems` returns null, the "too long" alert shows, as today.
    - After switching to checklist, `saveNew` stores `kind: 'checklist'` with the items.
    - Leaving with an empty draft writes nothing and shows no prompt.
    - Leaving with text shows `confirmDiscardNewNote`: "Discard this note?" / "Να απορριφθεί η σημείωση;", with the buttons Keep editing / Discard, in Greek Συνέχεια επεξεργασίας / Απόρριψη. Discard writes nothing.
    - `makeReminder` is not offered in new mode, and the ⋯ menu has only Convert.
  - **Existing mode:** all current tests still pass unchanged.
  - **Notes list view model:** `addNote` opens `/note/new` with `newNoteCategoryId`, shows no chooser, and calls no `service.create`.
- [ ] **Step 2: Run them to see them fail.**
- [ ] **Step 3: Implement.**
  - In new mode the view model builds its note in memory. It sets `kind: 'text'`, makes `save` a no-op so autosave writes nothing, and skips `deleteIfEmpty` when leaving.
  - Intercept leaving with `usePreventRemove` from expo-router, in the container. It is active when `isNewNote && !isEmpty && !saved`. Copy the pattern from `src/features/edit/EditReminderScreenContainer.tsx:75`.
  - In new mode the header shows Cancel on the left and Save on the right. Save is disabled while `!canSave`. Existing mode keeps today's Done / More.
  - Remove `NoteService.create(kind)` if nothing uses it any more, along with the chooser strings.
- [ ] **Step 4: Run jest, tsc and lint.** Expected: clean.
- [ ] **Step 5: Commit:** `feat(notes): a new note is saved only when you press Save; + always starts a text note`

### Task 5: E2E and screens

**Files:**
- Modify:
  - `.maestro/e2e/10-*.yaml` to `14-*.yaml`, plus `sub/` steps that use the chooser ("Text" / "Checklist"), the chips, or autosave of a new note
  - `.maestro/e2e/README.md`
- No app code, unless a flow exposes a bug. Then fix it test-first in its own commit.

- [ ] **Step 1: Update the flows.**
  - New notes: tap + → type → Save.
  - Checklists: + → ⋯ → Convert to checklist.
  - Filters: tap the filter button → tick the filters → Done.
  - Add to flow 11 or 12: tick 2 categories and see notes from both.
  - Add: open a new note, press Cancel without typing, and the list is unchanged.
- [ ] **Step 2: Build and run.**
  - Build the JS-only iOS release: `scratchpad/ios-swap-bundle.sh scratchpad/refactor-app/Admoneo.app <out>/Admoneo.app`.
  - Run suite 01–14 on the iPhone SE (`1D098B07-7602-49C6-A41E-9177E3CA2E5B`) and the iPhone 17 (`B6B087EC-45E4-4198-9254-2E11F5441E1F`). Expected: every rc=0.
  - On Android `emulator-5554`, rebuild the release APK, then run flows 01 and 10–14.
- [ ] **Step 3: Take screenshots on the SE.**
  - Screens:
    - the Notes list with the filter button
    - the filter sheet with 2 ticked
    - the categories screen
    - a new note with Cancel and Save
    - the discard prompt
  - Sizes and styles: large and accessibility-extra-large text, English and Greek, light and dark.
  - Read every PNG.
  - Save them to `.superpowers/qa/notes-polish/`.
- [ ] **Step 4: Commit:** `test(notes): e2e for Save on new notes and combined filters`
