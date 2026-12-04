# Plan 5: Large-text support and a single colour palette

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- Every screen works when the phone's text size is turned up (iOS Dynamic Type, Android font scale), with the iPhone SE as the reference device.
- The app has one colour palette (Periwinkle). The Orange palette and the Settings colour picker are removed.

**Architecture:**
- **Large text.** Central first:
  - per-variant growth caps in the shared `<Text>`
  - icons that grow with text in the shared `<Icon>`
  - a `useTextScale()` hook

  Then, per screen, a "large" layout that applies only when `fontScale >= 1.5`. At the default size, layouts are unchanged.
- **Single palette.** The palette type keeps only `periwinkle`. A stored `palette: 'orange'` from older installs is ignored on read, and the app falls back to Periwinkle.

**Tech Stack:** React Native 0.88 `Text` (`maxFontSizeMultiplier`, `adjustsFontSizeToFit`), `useWindowDimensions().fontScale`, expo-router native stack options, jest-expo + @testing-library/react-native, Maestro + `xcrun simctl ui content_size` / `adb shell settings put system font_scale` for screenshots.

**Spec:** `docs/superpowers/specs/2026-12-03-reminder-app-design.md` (theme tokens, settings, EN/EL).
- The owner approved the large-text design from SE screenshots of a throwaway spike, on 2026-12-04 / 05.
- The spike is the reference implementation, on local branch `spike/large-text` commit `6bb6196`. Read it with `git show 6bb6196 -- <file>`.
- The owner asked for the colour option to be removed on 2026-12-05.
- Reusable method: `~/.claude/skills/mobile-speed-and-text-size/SKILL.md`, Part 2.

## Global Constraints

- **No visual change at the default text size (`large` / font scale 1.0).** Before/after screenshots at the default size must match.
- **Per-variant growth caps** (`maxFontSizeMultiplier` default, callers may override):

| Variant | Cap |
|---|---|
| largeTitle | 1.4 |
| countdown | 1.4 |
| title | 1.6 |
| headline | 2.0 |
| body | 2.0 |
| callout | 2.0 |
| caption | 1.6 |
| overline | 1.6 |

- **Icons:** `size × min(fontScale, 2)`, with a `fixedSize` opt-out.
- **`useTextScale()`** returns `{ fontScale, isEnlarged: fontScale >= 1.15, isLarge: fontScale >= 1.5 }`.
- **Never edit `ios/` or `android/`** (Continuous Native Generation). Native changes go through `app.json` or config plugins.
- **Use `npx expo install`** for any dependency. None are expected.
- **EN + EL** for every user-facing string. Greek strings are longer: test both.
- **Telemetry and analytics:** never send titles, notes, ids or uid (unchanged rule).
- **No personal details** in code, commits or docs.
- **Before declaring a task done:** `npm test`, `npx expo lint` and `npx tsc --noEmit` must all be green.
- **Commits** end with the session's attribution lines.

## Review Focus

1. **Default-size regression.** A layout change that leaks into font scale 1.0 (e.g. a row now stacks at 1.0).
   - Test: render tests at `fontScale` 1.0 assert the side-by-side layout. The Task 2 screenshots at `large` are compared with `main`.
2. **Text that still cuts mid-word or hides key info at `accessibility-extra-large` on the SE.**
   Cases: Cancel wrapping, a title truncated to one line, History tabs clipped, "Pick…" clipped.
   - Test: Task 2 screenshot pass, every screen, EN + EL, light + dark, each screenshot read.
3. **Hidden primary action.** At large sizes the Add/Edit sheet's action must stay reachable without the keyboard.
   - Test: render test asserts the header Add/Save is present when `isLarge`. Screenshot of the sheet opened at full height.
4. **Old installs with `palette: 'orange'` saved.** They must load as Periwinkle without a crash or a write loop.
   - Test: Task 1 settings test with a stored `orange` value.
5. **Android font-scale change restarts the activity and loses an unsaved draft.**
   - Test: Task 2 config-plugin test asserts `fontScale|density` in `configChanges` of the generated manifest (via the plugin's mod function). Manual check: change font scale with the Add sheet open → draft kept.

---

### Task 1: One colour palette (remove Orange and the Settings colour picker)

**Files (modify):**
- `src/theme/palette.ts`: keep only `periwinkle`. `PaletteName = 'periwinkle'`. Drop the `orange` values.
- `src/theme/colors.ts`, `src/theme/ThemeProvider.tsx`, `src/theme/index.ts`: remove the palette parameter where it only selects between palettes. Keep the API minimal.
- `src/data/settings.ts`: remove `palette` from `Settings`. Reading old JSON with any `palette` value must ignore it.
- `src/app/_layout.tsx`: no `palette` prop.
- `src/features/settings/SettingsScreen.tsx` and `use-settings-view-model.ts`: remove the Colour section.
- `src/services/analytics.ts`: drop the `palette` setting event type.
- `src/services/alarm-scheduler.ts`: Android alarm-screen colours from the single palette.
- `src/i18n/locales/en.json`, `el.json`: remove unused palette strings.
- Tests: `src/theme/__tests__/*`, `src/data/__tests__/settings.test.ts`, `src/features/settings/__tests__/*`, `src/services/__tests__/alarm-scheduler.test.ts`, `src/__tests__/app-config.test.ts`. Update them; delete only tests of removed behaviour.

**Copy changes:**
- `store/en/app-store.md`, `store/en/google-play.md`: "Light and dark themes, and full English and Greek." (drop "two colours (Periwinkle and Orange)").
- `store/el/*`: "Φωτεινό και σκούρο θέμα και πλήρη ελληνικά και αγγλικά."
- `README.md` line 45: drop "two accent palettes".
- `site/el/privacy/index.html` and the EN twin: the settings list drops "colours" ("χρώματα"). Keep the EN/EL section ids identical; the site tests must pass.
- The store-text and site tests must stay green.

- [ ] **Step 1: Failing tests.**
  - The settings test: a stored `{"palette":"orange", ...}` loads without error, and `getSettings()` has no `palette` key.
  - The Settings screen test: no "Colour"/"Χρώμα" section and no "Orange"/"Periwinkle" option.
  - The palette test: `PALETTE_NAMES` equals `['periwinkle']`.
- [ ] **Step 2:** Run the tests; they fail.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test`, lint and tsc pass. `grep -rni "orange" src store README.md site` returns nothing user-facing.
- [ ] **Step 5:** Commit `refactor(theme): single periwinkle palette; remove colour picker`.

### Task 2: Large-text support on every screen (iOS + Android)

**Reference:** spike commit `6bb6196` on `spike/large-text`. Re-implement it cleanly with tests; do not cherry-pick blindly.

**Files:**
- Create:
  - `src/theme/useTextScale.ts`: the caps table `TEXT_SCALE_CAPS`, `ICON_SCALE_CAP = 2`, `useTextScale()`.
  - `src/theme/__tests__/useTextScale.test.ts`.
  - A config plugin `plugins/with-font-scale-config-changes.js`, registered in `app.json`. It adds `fontScale|density` to MainActivity `android:configChanges`.
- Modify:
  - `src/components/Text.tsx`: default `maxFontSizeMultiplier` from `TEXT_SCALE_CAPS[variant]`.
  - `src/components/Icon.tsx`: scales with `fixedSize` opt-out.
  - `src/app/_layout.tsx`: when `isLarge`, the sheet uses detents `[1]`; also explicit header title font style capped.
  - `src/features/home/components/HomeHeader.tsx`, `NextUpCard.tsx`, `ReminderRow.tsx`, `AddButton.tsx`.
  - `src/features/home/HomeScreen.tsx`: list bottom padding so the FAB never covers the last row.
  - `src/features/edit/EditReminderScreen.tsx`: header Cancel / action row with the title on its own line when large.
  - `src/features/edit/components/TimeChips.tsx`: the "Pick…" chip must not truncate.
  - `src/features/history/components/HistoryFilter.tsx`, `HistoryRow.tsx`; History search placeholder (shorter or capped).
  - `src/features/detail/ReminderDetailScreen.tsx`.
  - `src/components/GoogleSignInButton.tsx`, `src/features/settings/components/AccountSection.tsx`: one shared button height `44 × min(fontScale, 1.6)`.
  - Any other screen whose screenshot shows a problem.
- Test:
  - Render tests with a mocked `useWindowDimensions().fontScale` of 1.0 and 2.0 for `ReminderRow`, the `EditReminderScreen` header, `HistoryRow`, `NextUpCard`: assert the layout switch and that 1.0 keeps the current layout.
  - A config-plugin test.

- [ ] **Step 1: Failing tests:**
  - caps table values (exact numbers above)
  - `useTextScale` thresholds at 1.0 / 1.15 / 1.5 / 3.1
  - `<Text variant="largeTitle">` gets `maxFontSizeMultiplier` 1.4, while a caller override wins
  - `<Icon>` size 22 at fontScale 3 → 44, and `fixedSize` → 22
  - the per-component layout tests
  - the plugin test
- [ ] **Step 2:** Run the tests; they fail.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test`, lint and tsc pass.
- [ ] **Step 5: Screenshot pass**, debug build with Metro.
  - **Devices:**
    - iPhone SE 2 (iOS 26) simulator `1D098B07-7602-49C6-A41E-9177E3CA2E5B`, text sizes `large`, `extra-extra-extra-large`, `accessibility-extra-large`, `accessibility-extra-extra-extra-large`.
    - Android small phone AVD `A14_SmallPhone`, font scale 1.0 / 1.3 / 2.0.
  - **Screens:** Home (top + scrolled), Add sheet (top + scrolled), Edit sheet, Reminder detail, History (each tab), Settings (all sections), empty states.
  - **Variants:** EN light, plus EL dark at the largest size.
  - **Where:** save the screenshots under `.superpowers/qa/large-text/`, open every one with Read, and fix until nothing is cut mid-word, truncated where it matters, overlapping or hidden.
  - **Restore** the default sizes at the end.
- [ ] **Step 6:** Commit `feat(a11y): large text support (Dynamic Type / font scale) on every screen`.
