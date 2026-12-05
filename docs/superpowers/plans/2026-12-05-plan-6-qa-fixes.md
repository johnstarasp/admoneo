# Plan 6: QA fixes and field-to-field keyboard flow

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- Fix the bugs found in the end-to-end QA on iPhone and Android:
  - `.superpowers/qa/report.md`
  - `.superpowers/qa/report-android.md`, bugs B1–B16
- Make the text fields work as a keyboard chain: Next moves to the next field, and the last field finishes.

**Architecture:** Fixes stay in the existing MVVM structure: view models own behaviour, components own layout, and `src/theme` owns styling. Native Android changes go through config plugins or the `modules/alarm-kit` module, never generated `android/`. Branch `fix/plan-6-qa-fixes` is stacked on `feat/plan-5-large-text` (PR #19). Large-text support from Plan 5 must keep working, so every new UI must respect `useTextScale()` and the per-variant caps.

**Tech Stack:** Expo SDK 58, React Native 0.88, expo-router native stack (formSheet detents), `expo-status-bar`, react-native-keyboard-controller (`KeyboardAwareScrollView`), `@react-native-community/datetimepicker` config plugin, the `modules/alarm-kit` native module (Kotlin AlarmActivity), i18next, jest-expo.

**Spec:** `docs/superpowers/specs/2026-12-03-reminder-app-design.md`:
- §90: "Alert me with … Defaults to the Settings default; the sheet remembers the last choice."
- §95 and §116: Stop repeating ends the series.

## Global Constraints

- **Plans 1–5 still hold:** EN + EL for every string; never send titles, notes, ids or uid in analytics or telemetry; no personal details.
- **Never edit `ios/` or `android/`.** Use `npx expo install` for dependencies.
- **Large text keeps working:** caps body 2.0, title 1.6, largeTitle/countdown 1.4; icons scale by `min(fontScale, 2)`; large layouts at `fontScale >= 1.5`. At the default text size nothing changes except the fixes listed here.
- **Before declaring a task done:** `npm test`, `npx expo lint` and `npx tsc --noEmit` are green.
- **Commits** end with the session's attribution lines.
- **Decided by the controller** (the owner may revise):
  - **Countdown ≥ 24 h:** shows whole days, "in 3 days" / "σε 3 μέρες", with singular "in 1 day" / "σε 1 μέρα". The time label next to it then shows the weekday and date, e.g. "Tue, Dec 8 · 9:00 AM".
  - **Greek uppercase:** drop the tonos (accent) but keep the dialytika (two dots), e.g. ΕΠΟΜΕΝΟ, ΪΔΡΥΣΗ.
  - **Changing the default alert in Settings** clears the remembered last choice (`lastAlertMode = null`), so the next new reminder uses the new default. After that, the sheet remembers again (spec §90).
  - **Stop repeating** asks for confirmation first, then keeps the next pending occurrence and stops every later one. The reminder becomes one-time at that next time.
  - **Discarding a draft** (Cancel, back gesture, Android back) with typed changes asks "Discard changes?" (Keep editing / Discard). With no changes it closes at once.
  - **Add/Edit sheets on Android** open at full height (detent `[1]`). iOS keeps `[0.75, 1]` (QA showed it fine), and full height at large text (Plan 5).
  - **Skipped occurrences** appear in History under All, labelled "Skipped" / "Παραλείφθηκε". The Done and Missed filters don't include them.

## Review Focus

1. **Keyboard flow traps the user:** Next on the title must move to the note; the note's return key must close the keyboard (multiline note: a "Done" accessory or `submitBehavior` that blurs); the History search must close the keyboard on Search. Test: render tests fire `onSubmitEditing` on the title and assert the note received focus; screenshot of the keyboard return keys.
2. **Discard prompt on an untouched sheet, or a lost draft on a touched one:**
   - Test: a view-model test of `isDirty` for a new reminder (false at start, true after typing a title, choosing a time, or changing the mode).
   - The Edit screen: false right after load, true after any change.
   - A screen test asserts the prompt shows only when dirty.
3. **Status bar unreadable in one of the 4 combinations** (app theme light/dark × system light/dark), and on iOS when a sheet is open. Test: a render test asserts the `StatusBar` style follows the app's resolved scheme; screenshots of all four combinations.
4. **Stop repeating removes the visible next reminder, or leaves alarms scheduled after it.** Test: a service test that, after stop, exactly one pending occurrence remains (the next one), its alert stays scheduled, and later ones are cancelled.
5. **Countdown/date wrong at boundaries:** 23 h 59 m, exactly 24 h, 47 h, across midnight, DST change. Test: format tests at those boundaries, EN + EL.

---

### Task 1: Status bar and the top edge (B1, B6)
**Files:** `src/app/_layout.tsx` (themed `<StatusBar>` from expo-status-bar: `style` = `dark` on the light scheme, `light` on the dark scheme, following the app's *resolved* theme, not the system), `src/features/home/HomeScreen.tsx` (a status-bar backdrop so scrolled content doesn't show through on Android; on iOS a matching solid/blur strip of height `insets.top`), tests.
- [ ] Failing tests → implement → tests/lint/tsc → screenshots of the 4 theme combinations (Android API 36 + iPhone SE iOS 26) → commit `fix(ui): status bar follows the app theme; no content under it`.

### Task 2: Add/Edit sheet: keyboard flow, sheet height, scroll position, draft safety, default alert (B2, B3, B7, B14, new field chaining)
**Files:** `src/features/edit/EditReminderScreen.tsx`, `src/features/edit/use-edit-reminder-view-model.ts` (`isDirty`), `src/app/_layout.tsx` (Android detents `[1]`), `src/features/settings/use-settings-view-model.ts` (default alert clears `lastAlertMode`), `src/features/history/HistoryScreen.tsx` (search `returnKeyType="search"`, keyboard closes on submit), tests.
- **Field chain:**
  - Title: `returnKeyType="next"`, `submitBehavior="submit"`, `onSubmitEditing` focuses the note (ref).
  - Note: `returnKeyType="done"`; submitting blurs and closes the keyboard. Return must not insert a newline unless the note is multiline by design — check the current note design and keep newlines if it is.
  - Tapping a chip or picker closes the keyboard first.
  - **Accessibility:** the order is title → note → when → alert → repeat → snooze → Add.
- **B3:** opening Add with autofocus must show the title field, not scroll past it, on Android 8/11/14 and at font scale 1.3. Fix `KeyboardAwareScrollView` `bottomOffset` and the autofocus timing (focus after the sheet's transition ends), so the first typed character is never lost.
- **B14:** a discard prompt via `usePreventRemove` (expo-router / React Navigation) when `isDirty`, for Cancel, swipe-down, header back and Android back.
- [ ] Failing tests → implement → tests/lint/tsc → Maestro or manual run on Android (API 36 and A14 small phone) and iPhone SE, with screenshots → commit `fix(edit): field-to-field keyboard flow, sheet height and scroll, discard prompt, default alert`.

### Task 3: Formatting: countdown days, Greek uppercase (B4, B5)
**Files:** `src/i18n/format.ts` (countdown ≥ 24 h + date label), `src/theme/typography.ts` (remove `textTransform: 'uppercase'`) + `src/components/Text.tsx` (an `uppercase` helper for the `overline` variant that is locale-aware: `toLocaleUpperCase(lang)` and, for `el`, strip U+0301 / tonos after NFD, keeping U+0308), `src/features/home/components/NextUpCard.tsx` (date label), EN/EL strings (fix any duplicated words such as "ΜΕ ΜΕ" in uppercase labels), tests.
- [ ] Failing tests (boundaries in Review Focus 5; "Επόμενο · Ξυπνητήρι" → "ΕΠΟΜΕΝΟ · ΞΥΠΝΗΤΗΡΙ"; "ϊ"/"ΐ" keep the dialytika) → implement → green → commit `fix(i18n): countdown shows days; Greek uppercase without accents`.

### Task 4: Reminder detail and History behaviour (B8, B9)
**Files:** `src/features/detail/ReminderDetailScreen.tsx` + its view model, `src/services/reminder-service.ts` (stop-repeating semantics), `src/domain/history.ts` / `src/features/history/*` (skipped entries), EN/EL strings, tests.
- [ ] Failing tests (Review Focus 4; History All includes skipped, Done/Missed exclude it; the empty-state promise now holds) → implement → green → commit `fix(detail): confirm stop repeating and keep the next one; skipped shows in History`.

### Task 5: Android native polish (B15, B16)
**Files:**
- `app.json`: the `@react-native-community/datetimepicker` plugin's Android theming options (read its README for SDK 58's version first). Accent = periwinkle `brand`/`primary` from `src/theme/palette.ts`, light + dark. Remove the default teal.
- `modules/alarm-kit`: the Android AlarmActivity shows the localized Done/Snooze/Stop labels and time in the app's language and font (Manrope, already embedded). Pass the labels and locale from JS when scheduling, the same way the colours are passed (`src/services/alarm-scheduler.ts`).
- Tests (JS side: the labels/locale passed; plugin config shape).
- [ ] Failing tests → implement → green → Android emulator check: Greek app → ring an alarm → screenshot shows Greek labels, the app's time format and the Manrope font. Date/time pickers in light + dark, screenshot → commit `fix(android): themed date/time pickers; alarm screen follows the app language`.

### Task 6 (controller): final screenshot pass
iPhone SE (iOS 26) + Android A14 small phone + Android API 36:
- Home, Add (including the keyboard flow), Edit, the discard prompt, Detail (the stop-repeating prompt), History (with a skipped entry), Settings.
- EN light + EL dark, default and one large text size.
- Read every screenshot, and fix anything found in one fix wave.
