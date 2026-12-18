# Multi-select Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Select several rows in History, Home and Notes and act on them at once (History: Mark done, Delete from History; Home: Done, Snooze, Delete; Notes: Delete, Pin/Unpin), with a confirm before each delete and a 5-second Undo.

**Architecture:**
- **Data:** the domain gets one new rule: a non-pending tombstone is a settled slot. The services get bulk methods that each run as one serial op with one transaction and one re-plan.
- **Shared UI:** the selection state, the undo/deferred-commit store and three pure views live in `src/features/shared/selection/`.
- **Screens:** each screen's container wires these up; the views stay pure.

**Tech Stack:**
- Expo SDK 58, React Native, TypeScript, expo-router (native tabs and Stack headers)
- FlashList, react-native-gesture-handler ReanimatedSwipeable, Reanimated
- expo-sqlite (node-db in tests), Jest with @testing-library/react-native, Maestro

**Spec:** `docs/superpowers/specs/2026-12-17-multi-select-design.md`

## Global Constraints

- Owner component rules (AGENTS.md):
  - constants go in constants files
  - one component per file
  - arrow functions
  - memo components get a `displayName`
  - views are pure; logic lives in containers or hooks
  - tests follow the split
- No native prompts: confirms go through `showAlert` in `src/features/shared/prompts.ts`, which renders the app's own dialog or sheet. Never use `Alert` or `ActionSheetIOS`.
- No scroll bars: lists keep `{...NO_SCROLL_BARS}`.
- Every string goes in `src/i18n/locales/en.json` and `el.json`, with i18next plurals `_one` / `_other`. Greek uses the app's existing words (check `actions.*` in el.json).
- Analytics carry no titles, ids or category names. Counts are bucketed `'1' | '2-5' | '6-20' | '21+'`.
- Never edit `ios/` or `android/`. No new native dependencies.
- No AI attribution in commits.
- Before saying done: `npx tsc --noEmit`, `npx expo lint`, `npx jest`. Run only the new targeted Maestro flows.
- `UNDO_MS = 5000`.

## Review Focus

1. **A repeat's deleted past slot comes back** after the next refresh or sync. It must stay gone. Pinned in Task 1.
2. **Selected ids that leave the list** (filter change, search, a sync delete, an item hidden by a pending delete) must drop out of the selection and the count. Pinned in Task 4 (`useSelection` prune).
3. **The app goes to the background inside the undo window.** The pending delete must commit, not be lost. Pinned in Task 4 (undo-store background commit).
4. **A second bulk action while the Undo bar shows** must commit the first one before starting. Pinned in Task 4.
5. **Mark done on a mix of missed and already-done entries** must change only the missed ones, and its undo must restore only those. Pinned in Task 2.

---

### Task 1: Settled tombstones stay settled (domain + resolve)

**Files:**
- Modify: `src/domain/occurrence-rules.ts` (`reconcileReminder`)
- Modify: `src/services/reminder-service.ts` (`resolve`)
- Test: `src/domain/__tests__/occurrence-rules.test.ts`, `src/services/__tests__/reminder-service.test.ts`

**Interfaces:**
- Produces: the reconcile rule. A row with `deletedAt !== null && status !== 'pending'` is a settled slot:
  - in the repeat branch it is part of `taken`, and its `scheduledAt` feeds `cursor` like a live row;
  - in the once branch, if the reminder's own id is such a row, there is no new row and the reminder becomes `completed` (row was `done`) or `stopped` (anything else).
- `resolve(occId)` returns `null` when the stored row is a settled tombstone.

- [ ] **Step 1: Write the failing tests** (occurrence-rules.test.ts, use its `occ` / `reminder` / `daily9` helpers)
  - `it('a tombstoned missed slot of a repeat is not re-created')`:
    - daily 9:00 starting 15th;
    - rows: 15th `done` live, 16th `missed` with `deletedAt` set, 17th 9:00 `pending` live;
    - now = 17th 8:00;
    - expect no upsert with the 16th's id.
  - `it('a tombstoned latest past slot still advances the cursor')`:
    - rows: 15th `done` live, 16th `skipped` tombstoned, no pending;
    - now = 16th 10:00;
    - expect exactly one upsert, `pending` at 17th 9:00.
  - `it('a once reminder whose only row is a settled tombstone gets no new row and stops')`:
    - row `skipped` + `deletedAt`;
    - expect `upserts` `[]` and `reminder.status` `'stopped'`.
    - The same with a `done` tombstone gives `'completed'`.
  - `it('pending tombstones are still ignored (schedule edits re-plan)')`: the existing edit behaviour, with a pending tombstone at the slot; it gets resurrected.
- [ ] **Step 2: Run and see them fail**
  - Run: `npx jest src/domain/__tests__/occurrence-rules.test.ts -t "tombstone"`
  - Expected: the first three FAIL, the fourth PASS.
- [ ] **Step 3: Implement the rule in `reconcileReminder`.** Collect `settledTombstones = existing.filter(o => o.reminderId === r.id && o.deletedAt !== null && o.status !== 'pending')`, add their slots to `taken` and to the cursor candidates, and handle the once branch as above. Update the doc comment.
- [ ] **Step 4: Add the service test** `it('markDone on a settled tombstone is ignored and does not bring the entry back')`:
  - create a daily reminder;
  - tombstone its first row as `skipped` through `occurrences.upsertMany`;
  - expect `service.markDone(id)` to resolve `'ignored'`, and `settledHistory()` not to contain the id.
- [ ] **Step 5: Implement in `resolve`.** If `stored` exists with `deletedAt !== null && status !== 'pending'`, return `null`.
- [ ] **Step 6: Run** `npx jest src/domain src/services/__tests__/reminder-service.test.ts`. Expected: all PASS.
- [ ] **Step 7: Commit** `feat(domain): a non-pending tombstone is a settled slot that is never re-created`

### Task 2: ReminderService bulk methods and restore

**Files:**
- Modify: `src/services/reminder-service.ts`
- Test: `src/services/__tests__/reminder-service.test.ts` (new `describe('bulk')`)

**Interfaces:**
- Consumes: Task 1's rule.
- Produces (all public, each one `serial` op with one `mutate`):
  - `export type ReminderSnapshot = { reminders: Reminder[]; occurrences: Occurrence[] }`: the rows of every touched reminder as they were before the action. Empty when nothing changed.
  - `markDoneMany(occIds: readonly string[]): Promise<ReminderSnapshot>`: completes each id that resolves to `pending` or `missed`, and skips the rest.
  - `snoozeMany(occIds: readonly string[]): Promise<ReminderSnapshot>`: snoozes each `pending` occurrence of an `active` reminder by that reminder's `snoozeMinutes`.
  - `restore(snapshot: ReminderSnapshot): Promise<void>`: for each reminder in the snapshot:
    - tombstone its current pending rows whose id is not in the snapshot;
    - upsert the snapshot rows and the reminder with `updatedAt = now`;
    - then `persistReconciled`.
  - `deleteHistoryEntries(occIds: readonly string[]): Promise<void>`:
    - a `pending` row becomes `status 'skipped'`;
    - every row gets `deletedAt = now, updatedAt = now`;
    - then `persistReconciled` per reminder;
    - `touched` = the ids.
  - `deleteReminders(ids: readonly string[]): Promise<void>`: what `deleteReminder` does, for many reminders, in one transaction.

- [ ] **Step 1: Write the failing tests**
  - `markDoneMany completes missed and pending rows, ignores done ones, returns only what changed`: two reminders, one missed and one done; the snapshot has one reminder.
  - `markDoneMany re-plans once`: `scheduler.plans.length` goes up by exactly 1 for 3 ids.
  - `restore after markDoneMany brings back pending and drops the created next row`:
    - daily reminder: the pending row is done, which creates the next row;
    - after `restore`, the original row is `pending` and the next row is tombstoned.
  - `snoozeMany uses each reminder's own snoozeMinutes`: 10 and 30 minutes; check each new `fireAt`.
  - `deleteHistoryEntries hides done and missed entries and they stay gone after refresh`:
    - `loadHistoryItems` doesn't contain them;
    - `await service.refresh()` still doesn't.
  - `deleteHistoryEntries on an open missed one-time reminder stops it and leaves no pending row`.
  - `deleteReminders tombstones all, with one re-plan`.
- [ ] **Step 2: Run** `npx jest src/services/__tests__/reminder-service.test.ts -t bulk`. Expected: FAIL (methods missing).
- [ ] **Step 3: Implement the five methods and the type.** Reuse `resolve`, `complete`, `snooze`, `persistReconciled`, `alertedIdsOf` and `mutate`. Take the snapshot (`reminders.get` + `occurrences.listForReminder`) inside the serial op, before writing.
- [ ] **Step 4: Run** the same command. Expected: PASS. Then `npx jest src/services`: PASS.
- [ ] **Step 5: Commit** `feat(service): bulk done, snooze, delete, history delete and restore`

### Task 3: NoteService bulk methods

**Files:**
- Modify: `src/services/note-service.ts`
- Test: `src/services/__tests__/note-service.test.ts`

**Interfaces:**
- Produces:
  - `removeMany(ids: readonly string[]): Promise<void>`: tombstones every id in one write, then unlinks each note's reminders. As in `remove`, a failed unlink is only reported.
  - `setPinnedMany(ids: readonly string[], pinned: boolean): Promise<string[]>`: returns the ids whose pin actually changed.
    - Pinning puts the notes after the current pinned ones, keeping the order of `ids`.
    - Archived notes are left alone, as the single Pin does: an archived note can't be pinned.

- [ ] **Step 1: Write the failing tests**
  - `removeMany tombstones all and unlinks each`.
  - `setPinnedMany pins unpinned ones in order and returns only changed ids`: one is already pinned, one is archived; the result is the one that changed.
  - `setPinnedMany(changed, false) undoes it`.
- [ ] **Step 2: Run** `npx jest src/services/__tests__/note-service.test.ts -t Many`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(notes): bulk remove and pin`

### Task 4: Selection state, undo store, analytics and strings

**Files:**
- Create: `src/features/shared/selection/use-selection.ts`, `undo-store.ts`, `count-bucket.ts`, `constants.ts` (`UNDO_MS = 5000`)
- Modify: `src/services/analytics.ts` (`EventParams`), `src/i18n/locales/en.json`, `el.json`
- Test: `src/features/shared/__tests__/use-selection.test.ts`, `undo-store.test.ts`, `count-bucket.test.ts`

**Interfaces:**
- Produces `useSelection(visibleIds: readonly string[]): Selection`, where:
  ```ts
  type Selection = {
    active: boolean; selected: ReadonlySet<string>; count: number;
    start: (id?: string) => void;           // enter, optionally with one id
    toggle: (id: string) => void;
    setMany: (ids: readonly string[], on: boolean) => void;
    allSelected: boolean;                   // every visible id selected (false when none visible)
    exit: () => void;
  };
  ```
  It drops selected ids that are no longer in `visibleIds`. It exits on screen blur (`useFocusEffect` cleanup), on the Android back button while active (`BackHandler`, returning `true`), and when the app goes to the background (`AppState`). `start` plays `haptics.light()`. When the count changes while active, it calls `AccessibilityInfo.announceForAccessibility(t('selection.count', { count }))`.
- Produces from `undo-store.ts`:
  ```ts
  type UndoEntry = { message: string; hiddenIds: ReadonlySet<string>; undo: () => void; commit: () => void };
  showUndo(entry: UndoEntry): void   // commits the current entry first, then shows; commits itself after UNDO_MS
  undoCurrent(): void                // runs undo; no commit
  commitCurrent(): void              // runs commit now (used on background and by showUndo)
  subscribeUndo(l: () => void): () => void; getUndo(): UndoEntry | null;
  useHiddenIds(): ReadonlySet<string>  // ids hidden by the current entry (empty set when none)
  ```
  The store listens to `AppState` and calls `commitCurrent()` on `background`. `commit` and `undo` errors go to `telemetry.captureException`.
- Produces `countBucket(n: number): '1' | '2-5' | '6-20' | '21+'`.
- Analytics events:
  - `bulk_action: { screen: 'history' | 'home' | 'notes'; action: 'done' | 'snooze' | 'delete' | 'pin' | 'unpin'; count: '1' | '2-5' | '6-20' | '21+' }`
  - `bulk_undo: { screen: 'history' | 'home' | 'notes'; action: 'done' | 'snooze' | 'delete' | 'pin' | 'unpin' }`
- Strings (`selection.*`), EN:

  | Key | Text |
  |---|---|
  | `select` | Select |
  | `count_one` / `count_other` | {{count}} selected |
  | `selectAll` | Select all |
  | `deselectAll` | Deselect all |
  | `markDone` | Mark done |
  | `done` | Done |
  | `snooze` | Snooze |
  | `delete` | Delete |
  | `deleteFromHistory` | Delete from History |
  | `pin` | Pin |
  | `unpin` | Unpin |
  | `deleteHistoryTitle_one` | Delete 1 entry from History? |
  | `deleteHistoryTitle_other` | Delete {{count}} entries from History? |
  | `deleteHistoryBody` | The reminders themselves stay. |
  | `deleteRemindersTitle_one` | Delete 1 reminder? |
  | `deleteRemindersTitle_other` | Delete {{count}} reminders? |
  | `deleteRemindersBody` | Repeating ones stop for good. |
  | `deleteNotesTitle_one` | Delete 1 note? |
  | `deleteNotesTitle_other` | Delete {{count}} notes? |
  | `deleteNotesBody` | Their reminders stay. |
  | `undo` | Undo |
  | `deleted_*` | {{count}} deleted |
  | `doneToast_*` | {{count}} marked done |
  | `snoozed_*` | {{count}} snoozed |
  | `pinned_*` | {{count}} pinned |
  | `unpinned_*` | {{count}} unpinned |
  | `selected` | Selected |
  | `notSelected` | Not selected |
  | `nextUp` | Next up |

  Greek for each.

- [ ] **Step 1: Write the failing tests**
  - use-selection (`renderHook`):
    - `start('a')` gives active, count 1;
    - toggle;
    - `setMany`;
    - `allSelected`;
    - prune: rerender with `visibleIds` without 'a', and the count drops;
    - `exit` clears.
  - undo-store (fake timers):
    - commit runs after 5000 ms;
    - `undoCurrent` runs undo and never commit;
    - `showUndo` while one is shown commits the first;
    - an AppState 'background' event commits;
    - `useHiddenIds` returns the entry's ids, then empty after commit.
  - countBucket: 1→'1', 2→'2-5', 5→'2-5', 6→'6-20', 21→'21+'.
- [ ] **Step 2: Run** `npx jest src/features/shared`. Expected: FAIL.
- [ ] **Step 3: Implement** the files, events and strings.
- [ ] **Step 4: Run** `npx jest src/features/shared src/i18n src/services/__tests__/analytics.test.ts`. Expected: PASS. The i18n key-parity test passes, if there is one.
- [ ] **Step 5: Commit** `feat(selection): selection state, undo store, analytics and strings`

### Task 5: Shared views (pure)

**Files:**
- Create in `src/features/shared/selection/`: `SelectionCheckbox.tsx` (+ styles), `SelectionBar.tsx` (+ styles), `UndoBar.tsx` (+ styles), `UndoBarContainer.tsx`, `selection-bar-action.ts` (type)
- Modify: `src/features/home/components/SectionHeader.tsx` (optional trailing action)
- Test: `src/features/shared/__tests__/SelectionBar.test.tsx`, `UndoBar.test.tsx`, `SelectionCheckbox.test.tsx`, plus the SectionHeader test

**Interfaces:**
- `SelectionCheckbox({ checked }: { checked: boolean })`: a round 24-pt mark, filled `colors.tint` with a check when checked, otherwise an outline. Decorative (the row carries the accessibility state).
- `type SelectionBarAction = { key: string; label: string; icon: IconName; destructive?: boolean; disabled?: boolean; onPress: () => void }`
- `SelectionBar({ actions, bottom }: { actions: SelectionBarAction[]; bottom: number })`:
  - a floating card the width of the screen minus `space.lg`, sitting at `bottom`;
  - actions are spread evenly as icon + label;
  - when `useTextScale().isLarge`, it shows icons only, with `accessibilityLabel`;
  - it slides up on mount (Reanimated `FadeInDown`/`SlideInDown`; none under Reduce Motion).
- `UndoBar({ message, onUndo, bottom }: { message: string | null; onUndo: () => void; bottom: number })`: hidden when `message` is null. `accessibilityLiveRegion="polite"`.
- `UndoBarContainer({ bottom }: { bottom: number })`: reads the undo store and calls `undoCurrent`.
- `SectionHeader` gets `action?: { label: string; onPress: () => void }`, shown as a trailing text button.

- [ ] **Step 1: Write the failing tests**
  - Props only:
    - the bar renders labels and fires `onPress`;
    - disabled actions don't fire;
    - with large text it renders no label text, but the a11y labels are there;
    - UndoBar renders nothing for null and fires Undo;
    - the SectionHeader action renders and fires.
- [ ] **Step 2: Run** `npx jest src/features/shared src/features/home/__tests__`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(selection): checkbox, action bar, undo bar views`

### Task 6: History

**Files:**
- Modify:
  - `src/features/history/HistoryScreenContainer.tsx`, `HistoryScreen.tsx`
  - `components/HistoryRow.tsx`, `components/HistoryRowContainer.tsx`
  - `history-list.ts` (the day header carries its row ids)
  - `use-history-view-model.ts` (filters `useHiddenIds()`, exposes the bulk handlers)
- Create: `src/features/history/use-history-selection.ts`: builds the bar actions, confirm and undo for History
- Create: `.maestro/e2e/19-history-select.yaml`
- Test: `src/features/history/__tests__/` (view model, screen, row)

**Interfaces:**
- Consumes:
  - Task 2: `markDoneMany`, `restore`, `deleteHistoryEntries`;
  - Task 4: `useSelection`, `showUndo`, `useHiddenIds`, `countBucket`;
  - Task 5: the views.
- Rows:
  - `HistoryRow` gets `selecting: boolean`, `selected: boolean`, `onLongPress: () => void`.
  - While selecting, the checkbox shows at the leading edge, tap calls `onPress` (which the container makes a toggle), and `accessibilityRole="checkbox"` with `accessibilityState={{ checked: selected }}`.
- `HistoryListItem` header: `{ type: 'header'; key; label; ids: string[] }`.
- **Header** (`Stack.Screen` options, iOS and Android):
  - not selecting: `headerRight` Select;
  - selecting: `headerLeft` Cancel, `headerRight` Select all / Deselect all, title `selection.count`;
  - the search bar stays.
- **Actions:**
  - **Mark done** shows only when at least one selected item `isMissed(occ, now)`. It runs `markDoneMany(missed ids)`, then `showUndo` with an empty hidden set, `commit` a no-op, and `undo` → `restore(snapshot)`.
  - **Delete from History**: `showAlert(deleteHistoryTitle, deleteHistoryBody, [Cancel, Delete destructive])`. On Delete, `showUndo({ hiddenIds: selected, commit: () => deleteHistoryEntries(ids), undo: noop })`.
  - Both exit selection, play haptics (`success` for done, `light` for delete), and log `bulk_action`. Undo logs `bulk_undo`.
- With nothing selected, every bar action is `disabled`. The same rule applies on Home and Notes.
- The bottom bar and the Undo bar sit at `listBottomPadding`'s base (`insets.bottom + space.md`). The list's bottom padding grows by the bar height while selecting.

- [ ] **Step 1: Write the failing tests**
  - view model: hidden ids are filtered out of `days`.
  - screen:
    - long press enters selection;
    - row taps toggle and don't navigate;
    - day "Select all" selects that day's rows;
    - Mark done hidden when no missed one is selected;
    - Delete confirms through `showAlert` (mock `@/features/shared/prompts`) and then hides the rows;
    - Undo restores.
- [ ] **Step 2: Run** `npx jest src/features/history`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx jest src/features/history`. Expected: PASS.
- [ ] **Step 5: Write the Maestro flow** `19-history-select.yaml`:
  - seed two finished reminders the way the existing History flow does;
  - Select → tap both → Delete from History → confirm Delete → assert both gone → tap Undo → assert both back;
  - Select → tap one → Delete → confirm → wait 6 s → assert gone.
- [ ] **Step 6: Commit** `feat(history): multi-select with mark done, delete and undo`

### Task 7: Home

**Files:**
- Modify:
  - `src/features/home/HomeScreenContainer.tsx`, `HomeScreen.tsx`, `home-list.ts`, `use-home-view-model.ts`
  - `components/ReminderRow.tsx`, `ReminderRowContainer.tsx`
  - `components/HomeHeader.tsx`, `HomeHeaderContainer.tsx`
- Create: `src/features/home/use-home-selection.ts`, `.maestro/e2e/20-home-select.yaml`
- Test: `src/features/home/__tests__/`

**Interfaces:**
- Consumes:
  - Task 2: `markDoneMany`, `snoozeMany`, `deleteReminders`, `restore`;
  - Tasks 4 and 5.
- `flattenHome(sections, now, nextUp: HomeItem | null = null)`: when `nextUp` is given (only while selecting), it adds a `nextUp` header (`selection.nextUp`) and that row first.
- **HomeHeader:**
  - gets `selecting`, `count`, `allSelected`, `onSelect`, `onCancel`, `onToggleAll`;
  - not selecting: a "Select" text button at the right of the title row;
  - selecting: the title becomes the count, with Cancel on the left and Select all / Deselect all on the right.
  - The brand mark stays, so the launch-animation landing target doesn't move. Check `HeaderMark` still measures.
- **ReminderRow:**
  - gets `selecting`, `selected`, `onLongPress`;
  - while selecting: `ReanimatedSwipeable enabled={false}`, checkbox in place of the Done circle, tap toggles, the a11y role is checkbox.
- While selecting, Home hides: the Next up card (it's in the list instead), the pinned notes card, the consent and sign-in cards, and the Add button.
- **Actions:**
  - Done → `markDoneMany`; undo `restore`.
  - Snooze shows only if some selected item is pending and active → `snoozeMany`; undo `restore`.
  - Delete → confirm (`deleteRemindersTitle`/`Body`) → `showUndo` with `hiddenIds` = the selected occurrence ids, and commit `deleteReminders(unique reminder ids)`.
  - The view model filters hidden occurrence ids, so the reminder's row disappears, and a hidden Next up isn't shown.
  - Done keeps the All clear celebration: call `noteDone()` once.

- [ ] **Step 1: Write the failing tests**
  - `flattenHome` with `nextUp`;
  - the header in both modes (props only);
  - the row while selecting has no swipe and the checkbox state;
  - container: long press selects; Done on 2 calls `markDoneMany` once with both ids; Delete confirms, then hides, then commits after 5 s (fake timers).
- [ ] **Step 2: Run** `npx jest src/features/home`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Write the Maestro flow** `20-home-select.yaml`: add 3 reminders → Select → pick 2 → Done → assert done → Undo → assert open; pick 2 → Delete → confirm → assert gone.
- [ ] **Step 6: Commit** `feat(home): multi-select with done, snooze, delete and undo`

### Task 8: Notes

**Files:**
- Modify:
  - `src/features/notes/NotesScreenContainer.tsx`, `NotesScreen.tsx`
  - `components/NoteRow.tsx`, `NoteRowContainer.tsx`
  - `ManualNotesList.tsx`, `SortedNotesList.tsx`
  - `note-menu.ts` (`select` key), `constants.ts` (icon), `use-notes-view-model.ts` (hidden ids)
- Create: `src/features/notes/use-notes-selection.ts`, `.maestro/e2e/21-notes-select.yaml`
- Test: `src/features/notes/__tests__/`

**Interfaces:**
- Consumes: Task 3 `removeMany`, `setPinnedMany`; Tasks 4 and 5.
- `NoteActionHandlers` gets `onSelect: (note: Note) => void`. `noteMenuActions` lists `select` first for every note.
- **Header:**
  - not selecting: `headerRight` = Select plus the existing `SortMenuButton`;
  - selecting: Cancel on the left, Select all on the right, title is the count.
- **While selecting:**
  - `canDrag` is false;
  - swipes are disabled;
  - tap toggles;
  - long press toggles too (the sheet doesn't open);
  - the tip card and the Add button are hidden.
- **Actions:**
  - Pin when any selected, not archived note is unpinned, otherwise Unpin → `setPinnedMany` → undo `setPinnedMany(changed, !pinned)`.
  - Delete → confirm (`deleteNotesTitle`/`Body`) → `showUndo` with `hiddenIds`, commit `removeMany`.
- "Select all" covers what the current filter and search show, in both sections.

- [ ] **Step 1: Write the failing tests**
  - `noteMenuActions` starts with select;
  - container:
    - Select from the sheet enters with that note;
    - drag is off while selecting;
    - Pin on a mix pins only the unpinned;
    - Delete confirms, then hides, then commits.
- [ ] **Step 2: Run** `npx jest src/features/notes`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Write the Maestro flow** `21-notes-select.yaml`: add 3 notes → long press → Select → tap another → Pin → assert both pinned → Undo → assert unpinned; Select all → Delete → confirm → assert the empty state.
- [ ] **Step 6: Commit** `feat(notes): multi-select with pin and delete`

### Task 9: Gate

- [ ] Run `npx tsc --noEmit && npx expo lint && npx jest`. Expected: all pass; report the test count.
- [ ] Release simulator build (the skill's ad-hoc signing command; no native changes, so reusing the JS bundle with `ios-swap-bundle.sh` is fine).
  - Run flows 19, 20 and 21 on the iPhone SE and the iPhone 17, one device at a time.
  - Run 01-cold-launch as a smoke test.
  - Every line must show `rc=0`.
- [ ] Take screenshots of each screen in selection mode (EN light, EL dark, large text) and look at them for clipping.
- [ ] Commit any fixes. Push the branch and open a PR without attribution.
