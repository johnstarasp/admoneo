# Multi-select in History, Reminders (Home) and Notes: design

Status: draft, waiting for the owner's approval (2026-12-17).
Version: ships in the same version as the new launch animation (owner: "all in one version"). That is a minor bump, 0.5.0, because both are visible features.

## Why

Clearing out many items one at a time is tedious. History grows every day and has no way to remove anything. Home and Notes only work one item at a time.

## What the owner decided

- Multi-select on all three screens: History, Reminders (Home) and Notes.
- In History, "read" means **Mark done**: selected missed reminders become done after the fact.
- One version holds both this and the launch animation. The animation choice is still open.

## How it works for the person using the app

**Entering selection**
- Every screen gets a **Select** button in its header.
- History and Home: pressing and holding a row also starts selection, with that row already selected.
- Notes: pressing and holding a note already opens its actions sheet, so that sheet gets a **Select** item, which starts selection with that note selected.
- On iOS and Android, selection mode can be started with a haptic tick (the light one the app already uses).

**While selecting**
- Each row shows a round checkbox at its leading edge. Tapping a row toggles it; it does not open it.
- Swipe actions, drag-to-reorder and pull-to-refresh are off while selecting.
- The header shows "N selected", with **Cancel** on one side and **Select all** / **Deselect all** on the other.
- History and Home: each day header gets **Select all** for that day.
- A bar slides up from the bottom, above the tab bar, with the actions. Actions that don't apply to the current selection are hidden, not greyed out.
- Leaving the screen, switching tabs, or the app going to the background ends selection.
- With nothing selected the bar's actions are disabled; the mode stays until Cancel.

**Actions per screen**

| Screen | Actions | Notes |
|---|---|---|
| History | **Mark done**, **Delete from History** | Mark done shows only if a selected entry is missed. Delete removes only those past entries; the reminder and its future repeats stay. |
| Reminders (Home) | **Done**, **Snooze**, **Delete** | Snooze uses each reminder's own snooze length. Delete removes the whole reminder (same as today's swipe delete), including repeats. |
| Notes | **Delete**, **Pin** / **Unpin** | Pin shows when any selected note is unpinned; otherwise Unpin. |

**Safety**
- Every delete asks first, in the app's own bottom sheet (owner rule: no native alerts): "Delete 5 entries from History?" with the count, a short line saying what stays ("The reminders themselves stay."), and **Delete** / **Cancel**.
- After any bulk action, a small bar at the bottom says what happened ("5 deleted") with **Undo**, for 5 seconds.
  - Undo puts back exactly what changed (see Data and sync for how).
- Done and Mark done don't ask first; Undo covers them.

**Accessibility**
- Rows say "selected" / "not selected" and act as checkboxes for VoiceOver and TalkBack.
- The selection count is announced when it changes.
- Large text: the bottom bar wraps to icon-only buttons with labels for assistive tech if the labels don't fit.

## Data and sync

- **Delete from History** settles and tombstones the selected occurrences: an open (pending, past due) entry becomes `skipped`, and every selected row gets `deleted_at`. Sync carries it like other tombstones.
  - **Finding (2026-12-17):** today the reconciler ignores tombstones. A deleted past slot of a repeat would be re-created and shown again as missed, and a one-time reminder whose only row is deleted would get a fresh pending row. Rule added: **a tombstoned row that is not pending is a settled slot**. It counts as taken and advances the repeat cursor. A one-time reminder whose row is a settled tombstone becomes `completed` (if it was done) or `stopped`, and gets no new row. Only History delete makes such rows: edits, Stop repeating and Delete reminder tombstone pending rows only.
  - `resolve()` must not materialize a fresh row for a settled tombstone, so a stale notification's Done can't bring a deleted entry back.
  - Devices still on 0.4.0 don't know the rule and could re-create a deleted slot. That only affects people using two devices on different versions.
- **Mark done** in History reuses the `markDone` rules for each missed entry, so alerts and widgets update the same way as a single Done.
- **Snooze** uses each reminder's own snooze length, the same as swiping it. (The draft said "the default snooze from Settings". The reminder's own length is what a single Snooze already does.)
- Bulk actions run as **one** service call each: `markDoneMany`, `snoozeMany`, `deleteHistoryEntries`, `deleteReminders`, notes `removeMany` / `setPinnedMany`. Each does one write transaction, one alert re-plan and one widget refresh, not N of each.
- **How Undo works:**
  - **Deletes are delayed, not reverted.** The rows are hidden at once and actually deleted when the Undo bar goes: after 5 s, when another bulk action starts, or when the app goes to the background. Undo just shows them again. This avoids reverting tombstones, synced deletes and the note-reminder links that a note delete removes. Cost: if the app is killed within those 5 s, the delete doesn't happen and the items come back.
  - **Done and Snooze are reverted.** The service returns the rows as they were (`ReminderSnapshot`), and `restore(snapshot)` writes them back, tombstones any pending row the action created (the next repeat), and re-plans alerts.
  - **Pin and Unpin are reverted** by calling `setPinnedMany` again on the notes that changed.

**Home's Next up card:** while selecting, the Next up card shows as a normal row under a "Next up" header, so it can be selected like the others.

## Analytics

One event per bulk action: the screen, the action and a count bucket (`1`, `2-5`, `6-20`, `21+`). No titles, ids or category names (owner rule).

## Non-goals

- No multi-select inside a note (checklist items).
- No bulk edit of time, category or alert type.
- No "Select all" across filters you can't see: it selects only what the current filter and search show.
- No new "read" / "unread" state.

## Approaches considered

1. **Selection mode with a bottom action bar (picked).** It's the pattern iOS Mail, Photos and Files use, so people already know it. It has room for 2–3 actions per screen, and it works with VoiceOver.
2. **Swipe-to-select (drag down the checkboxes).** It's fast for long runs, but hard to discover. It also clashes with the existing swipe actions and drag-to-reorder. It could be added later on top of 1.
3. **Bulk actions only through filters (e.g. "Clear all missed").** It's simple, but it isn't what the owner asked for: they want to pick items. A "Clear all" shortcut can be added later.

## Owner rules that apply

- Views stay pure. The selection state lives in one shared hook (`useSelection`) used by each screen's view-model or container.
- Constants go in constants files. One component per file. Arrow functions. memo components get a displayName.
- No native prompts, and no scroll bars.
- Every string in EN and EL.
- Checks: `npx tsc --noEmit`, `npx expo lint`, `npx jest`. Targeted Maestro flows go in a new `.maestro/e2e/` flow per screen.

## Left to the builder

- Exact icons for the bar actions (SF Symbols / Material equivalents already in the app).
- Bar and checkbox animation timings, within the app's existing motion tokens.
- Whether the Undo bar is a new shared component or reuses an existing banner style.
