# Checklists, Home pins and note↔reminder links Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Step 3 of the notes feature: checklist notes and the type switch, pinned notes on Home, and "Make reminder" with the note↔reminder link both ways ("From note" on a reminder, a Reminders section on a note).

**Architecture:** Pure checklist and prefill rules go in `src/domain/notes.ts` (or a sibling `checklist.ts`). `NoteService` gains item saves, the type switch and `getNote`. Reminders gain a nullable `noteId`, which is written once at creation and cleared when its note is deleted. The Add sheet takes an optional `noteId` route param and prefills from the note. Home gets a `PinnedNotesCard` plus container. Every screen keeps the Container → pure view split.

**Tech Stack:** Expo SDK 58, expo-router 58 (typed routes), RN 0.88, expo-sqlite, react-native-reorderable-list (already installed), Jest + RNTL, Maestro.

**Spec:** `docs/superpowers/specs/2026-12-09-notes-and-tabs-design.md`: §2, §4, §6.3, §7.2–7.5, §7.7–7.8, §8.1–8.2, §8.4, §9 item 3, §10.

## Global Constraints

- **AGENTS.md component rules:**
  - constants live in `constants.ts`
  - one component per file
  - arrow functions
  - `memo` components get a `displayName`
  - views are pure; logic goes in a `…Container` or a view-model hook
  - views may read only theme, translations, insets and text scale
- **Native code:** never edit `ios/` or `android/`. No new dependencies.
- **Strings:** every user-facing string goes in `en.json` **and** `el.json`, short and plain.
- **Analytics carry no content:** no titles, text, item text, category names or ids. This plan adds only `note_to_reminder` (no properties), and `note_created {kind}` now also fires with `checklist`.
- **Limits:**
  - note title ≤ 200; text body ≤ 10 000
  - checklist: at most 500 items, each ≤ 500 characters
  - a reminder prefill is capped at title 200 and note 1000 (the Add sheet's existing limits)
- **Autosave** works as in plan 8: 500 ms after the last change, and right away on leave, blur, background or inactive. Item edits and ticks go through the same autosave; never write on every keystroke.
- **Empty note:** no title, empty body, and no item with non-blank text. It is discarded on leaving.
- **Linked reminders are never changed by note actions,** except that deleting a note clears `noteId` on its reminders. Archive, unpin, type switch and edits never touch a reminder.
- **Home on an iPhone SE:**
  - the card shows at most 3 pinned notes, or 1 when `useTextScale().isLarge`
  - "Next up" must stay visible above the fold at default text size and at accessibility-extra-large, with the maximum pins showing
  - the limit is computed in the container and passed as a prop
- **Simulators:** iPhone SE `1D098B07-7602-49C6-A41E-9177E3CA2E5B`, iPhone 17 `B6B087EC-45E4-4198-9254-2E11F5441E1F`, Android `emulator-5554`.
- **Commits:** no attribution lines of any kind (no Co-Authored-By, no Claude-Session, no "Generated with").

## Rulings made while planning

1. **`noteId` survives reminder writes that don't carry it.** `ReminderRepository.upsert` sets `note_id = COALESCE(excluded.note_id, reminders.note_id)`.
   - Edits, sync pulls (remote docs have no `noteId` until plan 10), done and snooze all keep the link.
   - Only `clearNoteLink(noteId)` clears it.
   - Cost if wrong: plan 10 must add an explicit clear path for remote unlinks.
2. **Checklist → text asks first only when an item is ticked.** Without ticks nothing is lost.
3. **Ticked items:** a newly ticked item goes to the end of the done group. An unticked item goes to the end of the open group. Untick all keeps the current order, so the former done items follow the open ones.
4. **The type switch** is a header "More" button (⋯), shown when the keyboard is down. The Done button replaces it while the keyboard is up. The on-screen action bar keeps Pin, Make reminder, Archive and Delete.
5. **An archived note** offers neither Pin nor Make reminder, on screen or in the long-press menu (Unarchive and Delete only, as in plan 8).
6. **A prefilled Add sheet counts as untouched.** Cancelling it without edits closes without the discard prompt, and nothing is created.
7. **Reminder states on a note** are:
   - `upcoming` (active with a pending occurrence)
   - `stopped`
   - `done` / `missed` (the last settled occurrence)
   - `none` (no occurrence yet)
   Deleted reminders are not listed.

## Review Focus

1. **A reminder edited or synced after Make reminder keeps its link** ("From note" still shows). Task 2 has the repository test.
2. **Deleting a note while the reminder made from it is ringing or upcoming:** the reminder still rings and stays on Home; only "From note" disappears. Task 2 has the service test.
3. **Text → checklist → text with blank lines, leading "• " or "- ", and Greek:** no text is lost, and blank lines don't become empty items. Task 1 has the domain test.
4. **Pressing Return quickly several times in a checklist:** each press adds exactly one item, focus lands on the new item, and autosave saves the final list. Task 4 has the view-model test.
5. **Home with 3 pinned notes at accessibility-extra-large on the SE:** "Next up" is still visible without scrolling. Task 6 has the screenshot check.

---

### Task 1: Domain rules: checklist, type switch, prefill, reminder state

**Files:**
- Create: `src/domain/checklist.ts`, `src/domain/__tests__/checklist.test.ts`
- Modify: `src/domain/notes.ts`
  - `isEmptyNote`: also consider items
  - `previewLine`: a checklist shows its open items
  - add `checklistProgress`
- Modify: `src/domain/notes-constants.ts` (`MAX_ITEMS = 500`, `MAX_ITEM_TEXT = 500`)

**Interfaces (produces):**
- `toggleItem(items: ChecklistItem[], id: string): ChecklistItem[]` (Ruling 3)
- `addItemAfter(items, afterId: string | null, newId: string): ChecklistItem[]` (null = at the end of the open group; no-op at `MAX_ITEMS`)
- `removeItem(items, id): ChecklistItem[]`
- `editItem(items, id, text): ChecklistItem[]` (sliced to `MAX_ITEM_TEXT`)
- `untickAll(items): ChecklistItem[]`
- `moveOpenItem(items, fromIndex: number, toIndex: number): ChecklistItem[]`
  - indexes are within the open group; done items are untouched
- `textToItems(body: string, newId: () => string): ChecklistItem[]`
  - one item per non-blank line, trimmed
  - strips one leading `• `, `- ` or `* `
  - capped at `MAX_ITEMS`
- `itemsToText(items): string`: lines joined by `\n`, done and open, in list order
- `hasTickedItems(items): boolean`
- `checklistProgress(items): { done: number; total: number }`, counting non-blank items only
- `reminderPrefillFrom(note: Note): { title: string; note: string | null }`
  - **title:** the note's title, else the first non-blank body line, else the first open item; then trimmed and sliced to 200
  - **note:**
    - for text, the body trimmed and sliced to 1000
    - for a checklist, the open items as `• text` lines, sliced to 1000
    - `null` when empty
- `noteReminderState(reminder: Reminder, occurrences: Occurrence[]): { kind: 'upcoming'; at: number } | { kind: 'done' | 'missed' | 'stopped' | 'none'; at: number | null }` (Ruling 7)
  - `at` is the next `fireAt` for `upcoming`, and the settled time otherwise

- [ ] **Step 1: Write the failing tests.** In `checklist.test.ts`:
  - `toggleItem` moves a ticked item to the end of the done group, and an unticked one to the end of the open group.
  - `addItemAfter` inserts right after the given open item; `null` appends to the open group; at 500 items nothing changes.
  - `moveOpenItem([a,b,c(done)], 0, 1)` gives `[b,a,c]`.
  - `textToItems("Milk\n\n• Eggs\n- Καφές \n")` gives the texts `["Milk","Eggs","Καφές"]`.
  - `itemsToText` of those gives `"Milk\nEggs\nΚαφές"`.
  - A text → checklist → text round trip keeps every non-blank line (Review Focus 3).
  - `checklistProgress` skips blank items.
  - `reminderPrefillFrom`:
    - a titled text note gives its title, with the body as the note
    - an untitled checklist `[x(done), "Buy milk", "Eggs"]` gives title `"Buy milk"` and note `"• Buy milk\n• Eggs"`
    - a 300-character title is cut to 200
    - an empty body gives note `null`
  - `noteReminderState` covers each of its 5 kinds.

  In `notes.test.ts`: `isEmptyNote` is false for a checklist with one non-blank item and true when every item is blank; `previewLine` of a checklist joins its open items.
- [ ] **Step 2:** `npx jest src/domain`. Expected: FAIL (the functions are not defined).
- [ ] **Step 3:** Implement. All functions are pure and return new arrays.
- [ ] **Step 4:** `npx jest src/domain`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(notes): checklist, type switch and reminder prefill rules`.

### Task 2: Data + services: items, type switch, getNote, reminder noteId and link clearing

**Files:**
- Modify: `src/domain/types.ts` (`Reminder.noteId: string | null`)
- Modify: `src/data/reminder-repository.ts`
  - `fromRow` reads `note_id`
  - `upsert` writes `note_id` with COALESCE (Ruling 1)
  - add `clearNoteLink(noteId, now)`, `listByNote(noteId)` and `noteIdsWithUpcoming()`
- Modify: `src/services/reminder-service.ts`
  - `ReminderDraft.noteId?: string | null`, set only by `create`
  - add `loadNoteReminders(noteId): Promise<{ reminder: Reminder; state: NoteReminderState }[]>`, newest `createdAt` first
  - add `loadNoteIdsWithUpcoming(): Promise<Set<string>>`
- Modify: `src/services/note-service.ts`
  - `NotePatch` gains `items`
  - add `setKind(id, kind)` and `getNote(id)`
  - `remove(id)` clears reminder links in the same transaction
  - `NoteServiceDeps` gains `reminders: Pick<ReminderRepository, 'clearNoteLink'>`
- Modify: the sync mapping (`src/domain/sync-docs.ts`) so that a reminder doc built from a local reminder doesn't fail on the new field. The remote → local mapping gives `noteId: null`, which COALESCE then keeps as the local link.
- Modify: `src/services/app-services.tsx` (wiring)
- Tests: `src/data/__tests__/reminder-repository.test.ts`, `src/services/__tests__/note-service.test.ts`, `src/services/__tests__/reminder-service.test.ts`, and the fixtures (`makeReminder` gets `noteId: null`)

**Interfaces (produces):**
- `NoteService.setKind(id: string, kind: NoteKind): Promise<void>`
  - text → checklist: `items = textToItems(body)`, `body = ''`
  - checklist → text: `body = itemsToText(items)`, `items = []`
  - the same kind is a no-op
- `NoteService.getNote(id): Promise<Note | null>` returns null when the note is deleted.
- `ReminderService.create(d)` persists `d.noteId ?? null`; `update` never changes `noteId`.
- `type NoteReminderState` (from Task 1) is re-exported for the UI.

- [ ] **Step 1: Write the failing tests:**
  - **repository:**
    - upsert with `noteId: 'n1'`, then upsert the same reminder with `noteId: null`: the link is still `'n1'` (Review Focus 1)
    - `clearNoteLink('n1', now)` sets it to null and bumps `updated_at`
    - `noteIdsWithUpcoming` returns only notes whose active reminder has a pending occurrence
  - **reminder service:**
    - `create({..., noteId: 'n1'})` stores the link
    - `update` keeps it
    - `loadNoteReminders` is ordered newest first, with states
  - **note service:**
    - `save(id, { items })` round-trips the items
    - `setKind` converts both ways with no text lost
    - `getNote` returns null after `remove`
    - `remove` clears the link, and the reminder stays active with its pending occurrence untouched (Review Focus 2)
    - `remove` runs in one transaction with the tombstone
  - **note repository:** a row with corrupt `items_json` reads as `items: []` instead of throwing (a plan 8 deferred item)
- [ ] **Step 2:** `npx jest src/data src/services`. Expected: FAIL.
- [ ] **Step 3:** Implement. Both services call `notifyChanged()` after writes, as they do today.
- [ ] **Step 4:** `npx jest`, `npx tsc --noEmit`. Expected: all green.
- [ ] **Step 5:** Commit: `feat(notes): checklist storage, type switch and note links on reminders`.

### Task 3: Notes list: create picks a type, checklist rows, ⏰ mark, Make reminder in the menu

**Files:**
- Modify: `src/features/notes/use-notes-view-model.ts`
  - `addNote` first asks for Text or Checklist (native action sheet on iOS, alert buttons on Android, as in `note-actions.ts`), then `create(kind)` and `openNote`
  - expose `upcomingNoteIds: ReadonlySet<string>` through a live query on `loadNoteIdsWithUpcoming`
- Modify: `src/features/notes/note-actions.ts`: the menu for a non-archived note becomes Pin/Unpin · Make reminder · Archive · Delete (Ruling 5)
- Modify: `src/features/notes/notes-navigation.ts`: `openNewReminderFromNote(noteId)` → `router.push({ pathname: '/reminder/new', params: { noteId } })`
- Modify: `NoteRow.tsx`, `NoteRowContainer.tsx` and the `sameRow` memo
  - new props `progress: { done: number; total: number } | null` (checklists only, shown as "3/8") and `hasUpcomingReminder: boolean` (a small alarm icon)
  - the accessibility label includes both
- Modify: `en.json`, `el.json`
- Tests: the view-model, `NoteRow` and `note-actions` tests

- [ ] **Step 1: Write the failing tests:**
  - the add-note chooser creates a `checklist` note and opens it
  - `note_created` is tracked with `{ kind: 'checklist' }`
  - the menu for an active note lists Make reminder, which calls `openNewReminderFromNote(id)`
  - the menu for an archived note has no Make reminder
  - `NoteRow` renders "3/8" for progress `{3,8}`, and an alarm mark when `hasUpcomingReminder`
  - the row memo re-renders when either prop changes
- [ ] **Step 2:** Run those tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run those tests, then `npx jest`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(notes): choose text or checklist, checklist progress and reminder marks in the list`.

### Task 4: Note screen: checklist editor and type switch

**Files:**
- Modify: `src/features/notes/use-note-view-model.ts`
  - the draft becomes `{ title, body, items }`, with the same `useAutosave`
  - add `addItemAfter`, `editItem`, `removeItemIfEmpty` (backspace on an empty item), `toggleItem`, `moveOpenItem`, `untickAll` and `focusItemId`
  - add `switchKind()`: it asks first per Ruling 2 (via `showAlert`), flushes the draft, then calls `setKind`
- Create:
  - `src/features/notes/components/ChecklistEditor.tsx` (pure): the open items, which are draggable with the handle pan from `useHandleDragPan`, then the done items, an "Add item" row, and "Untick all" when any item is ticked
  - `ChecklistItemRow.tsx` (pure): a checkbox with `accessibilityRole="checkbox"` and `checked` state, a `TextInput` that is `multiline` and submits on Return, and the drag handle (open items only)
  - `ChecklistEditorContainer.tsx`: refs, focus and drag pans
  - a `.styles.ts` for each
- Create: `NoteMoreButton.tsx` (pure; the header ⋯), with the Container in `NoteHeader` logic (Ruling 4). It offers Convert to checklist / Convert to text.
- Modify: `NoteScreen.tsx` and `NoteScreenContainer.tsx`: render `ChecklistEditorContainer` for a checklist instead of the body input
- Modify: `en.json`, `el.json`
- Tests: `use-note-view-model.test.ts`, `ChecklistEditor.test.tsx`, `ChecklistItemRow.test.tsx`, `NoteScreen.test.tsx`

- [ ] **Step 1: Write the failing tests:**
  - **view model:**
    - `addItemAfter('a')` three times in a row creates three items in order, and `focusItemId` is the last one (Review Focus 4)
    - a single autosave after 500 ms saves all three
    - backspace on an empty item removes it and focuses the previous one
    - `toggleItem` follows Ruling 3
    - `switchKind` on a checklist with a ticked item asks first, and Cancel changes nothing
    - without ticks it switches at once
    - leaving a checklist whose items are all blank deletes the note
  - **views:**
    - done items render struck through, after the open ones
    - the drag handle shows only on open items
    - "Untick all" shows only when an item is ticked
    - accessibility actions on each open item: Move up, Move down, Delete
  - **large text:** item text wraps with no single-line truncation
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement. Reuse plan 8's `ScrollViewContainer` + `NestedReorderableList` pattern from `ManualNotesList`, inside the editor's scroll view.
- [ ] **Step 4:** Run them, then `npx jest`, `tsc` and lint. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(notes): checklist editing and switching a note between text and checklist`.

### Task 5: Make reminder and the link back

**Files:**
- Modify: `src/app/reminder/new.tsx`: read `noteId` with `useLocalSearchParams` and pass it as `<EditReminderScreenContainer noteId={noteId} />`
- Modify: `src/features/edit/EditReminderScreenContainer.tsx` and `use-edit-reminder-view-model.ts`
  - `useEditReminderViewModel(reminderId?, noteId?)`
  - when creating from a note: load it with `notes.getNote`, then set the title and note from `reminderPrefillFrom`
  - the prefilled values are the baseline, so the form counts as untouched (Ruling 6)
  - save passes `noteId`
  - on success, `track('note_to_reminder')`
  - a missing or deleted note means a plain empty Add sheet
- Modify: `src/features/notes/NoteScreen.tsx` and its container:
  - the action bar gets **Make reminder** (hidden when archived)
  - add a **Reminders** section: the pure `NoteRemindersSection.tsx` plus `NoteReminderRow.tsx`, fed by a live query on `loadNoteReminders`
  - each row shows the reminder title, a state label with its time or date, and opens `/reminder/[id]`
  - the section is hidden when the list is empty
- Modify: the reminder detail screen (`use-reminder-detail-view-model.ts`, `ReminderDetailScreen.tsx`)
  - add `fromNote: { id: string; title: string } | null`, using `displayTitle` and `getNote`
  - a "From note: <title>" row opens `/note/[id]`
  - it is hidden when the note is missing or deleted; an archived note still opens
- Modify: `src/services/analytics.ts` (the `note_to_reminder` event), `en.json`, `el.json`
- Tests: the edit view-model test, the detail view-model and view tests, the `NoteRemindersSection` test, the `NoteScreen` test

- [ ] **Step 1: Write the failing tests:**
  - **Add sheet:**
    - with `noteId` it prefills the title and note from `reminderPrefillFrom`
    - Cancel right away shows no discard prompt and creates nothing
    - saving creates a reminder with `noteId`
    - `note_to_reminder` is tracked
  - **detail:** `fromNote` is set for a linked live note, also when archived, and null after the note is removed
  - **NoteRemindersSection:** rows come newest first with each state's label; nothing renders for an empty list
  - **NoteScreen:** Make reminder is hidden for an archived note
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npx jest`, `tsc` and lint. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(notes): make a reminder from a note, with links both ways`.

### Task 6: Pinned notes on Home

**Files:**
- Create:
  - `src/features/home/components/PinnedNotesCard.tsx` (pure). Props: `notes: { id; title; color }[]`, `showSeeAll: boolean`, `onOpen(id)`, `onSeeAll()`. Each title is one line, truncated, with a category colour mark and a pin icon.
  - `PinnedNotesCard.styles.ts`
  - `PinnedNotesCardContainer.tsx`:
    - a live query of the notes and categories, then `arrangeNotes(..., { filter: all })` and its `.pinned`
    - `limit = isLarge ? 1 : 3`
    - `showSeeAll = pinned.length > limit`
    - `onSeeAll` is `router.navigate('/notes')`
    - renders nothing when no note is pinned
- Modify: `src/features/home/HomeScreen.tsx` (or its list header): render the card container below the consent and sign-in cards, above Next up
- Modify: `en.json`, `el.json`
- Tests: `PinnedNotesCard.test.tsx`, `PinnedNotesCardContainer.test.tsx`

- [ ] **Step 1: Write the failing tests:**
  - **container:**
    - 4 pinned notes at fontScale 1 give 3 rows, in pinned My order, plus See all
    - at fontScale 2 they give 1 row plus See all
    - 1 pinned note at fontScale 2 gives 1 row and no See all
    - 0 pinned notes render nothing
    - an archived note is never shown
  - **view:** tapping a row calls `onOpen(id)`, and each title has `numberOfLines={1}`
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx jest`. Then build a JS-only release bundle into the SE app (`ios-swap-bundle.sh`), pin 3 notes, and take screenshots of Home at `large` and `accessibility-extra-large`. Read them: "Next up" must be visible without scrolling (Review Focus 5). Restore `large`.
- [ ] **Step 5:** Commit: `feat(home): pinned notes card above Next up`.

### Task 7: E2E, performance re-check, large text, Android

**Files:**
- Create:
  - `.maestro/e2e/12-checklist.yaml`: create a checklist, add 3 items with Return, tick one (it moves down), untick all, convert to text and back, kill and relaunch, and check the items are still there
  - `.maestro/e2e/13-pins-home.yaml`: pin 4 notes, check Home shows 3 plus "See all notes", tap a pin to open the note, tap See all to land on Notes
  - `.maestro/e2e/14-note-reminder.yaml`: from a note's long-press menu choose Make reminder; check the prefilled title; pick "In 30 min" and Add; the note's Reminders section lists it; open it to see "From note"; tap that to get back to the note; delete the note and check the reminder is still on Home without "From note"
- Modify: `.maestro/e2e/suite.sh` (add 12–14), `.maestro/perf/seed-notes.py` (a mix of about one third checklists with 3–10 items, and some pinned), `.maestro/README.md`
- Report: `.superpowers/qa/perf-notes/report.md` (git-ignored); add the plan 9 rows

- [ ] **Step 1:** Write the three flows. Run each on the SE until rc=0. Fix app bugs test-first, in separate commits.
- [ ] **Step 2:** Run the full suite (01–14) on the SE and the iPhone 17, and 01, 10, 11, 12, 13 and 14 on Android (`emulator-5554`, a release APK). Expected: every line rc=0.
- [ ] **Step 3:** Re-run the fling with 120 mixed notes on the SE using the temporary rAF probe (never commit it). Expected: ≤ 1% dropped frames and no blank rows. Then type a 2000-character body and add 50 checklist items quickly. Expected: no lag, and everything is stored.
- [ ] **Step 4:** Take screenshots on the SE of:
  - the checklist editor, Home with pins, the Make reminder sheet, the note's Reminders section and the "From note" row
  - at `large` and `accessibility-extra-large`, light and dark, EN and EL

  Read them all and fix anything cut off or split mid-word. Restore `large` and English.
- [ ] **Step 5:** Commit: `test(notes): e2e for checklists, Home pins and note reminders`.

---

## Self-review notes

- **Spec coverage:**

  | Spec section | Covered by |
  |---|---|
  | §7.2 progress, ⏰ mark and Make reminder in the menu | Task 3 |
  | §7.3 create chooser | Task 3 |
  | §7.3 checklist editing and type switch | Task 4 |
  | §7.3 Reminders section, §7.4 | Task 5 |
  | §7.5 | Task 6 |
  | §7.8 link clearing | Task 2 |
  | §8.4 `note_to_reminder` | Task 5 |
  | §10 E2E and perf | Task 7 |

  Sync (§8.3) is plan 10.
- **Deferred plan 8 items picked up here:**
  - `getNote` (Task 2) replaces `listNotes` on every autosave
  - guard `JSON.parse(items_json)` in `fromRow`: a corrupt row reads as `[]` (Task 2, with a test)
