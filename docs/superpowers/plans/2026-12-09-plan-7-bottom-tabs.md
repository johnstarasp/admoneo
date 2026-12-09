# Plan 7: Bottom tabs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move History and Settings from Home's header buttons into native bottom tabs (Home · History · Settings), with no other change in behaviour. The Notes tab is added in plan 8.

**Architecture:**
- The root native Stack keeps every pushed screen and sheet. Its first screen becomes a `(tabs)` group rendered with `NativeTabs` from `expo-router/native-tabs`.
- The Home tab is a plain screen (it draws its own header).
- History and Settings each get a one-screen native Stack inside their tab, so they keep today's native header.
- URLs don't change: `/`, `/history`, `/settings`, `/reminder/...`. Deep links, notification and alarm taps, screen tracking and the launch animation's `pathname === '/'` check keep working untouched.

**Tech Stack:** Expo SDK 58 (expo-router 58.0.34, `expo-router/native-tabs`), React Native 0.88, TypeScript strict, Jest + expo-router/testing-library, Maestro.

**Spec:** `docs/superpowers/specs/2026-12-09-notes-and-tabs-design.md` (§7.1, §8.2 `src/app`, §9 step 1, §10)

## Global Constraints

- **Component rules** (AGENTS.md):
  - constants in `constants.ts`
  - one component per file
  - arrow functions; a `memo` component gets a `displayName`
  - pure views, with logic in `…Container`
- **Native folders:** never edit `ios/` or `android/`. No new packages in this plan.
- **Strings:** every new user-facing string goes in `src/i18n/locales/en.json` **and** `el.json`.
- **Done means:** `npx tsc --noEmit`, `npx expo lint` and `npx jest` all pass.
- **Commits:** no AI attribution lines (no Co-Authored-By, no Claude-Session, no "Generated with").
- **Large text:** must work up to accessibility sizes on the iPhone SE (`1D098B07-7602-49C6-A41E-9177E3CA2E5B`). The iPhone 17 is `B6B087EC-45E4-4198-9254-2E11F5441E1F`.
- **Tab icons:**

  | Tab | iOS SF Symbol | Android Material |
  |---|---|---|
  | Home | `house` / `house.fill` | `home` |
  | History | `clock.arrow.circlepath` | `history` |
  | Settings | `gearshape` / `gearshape.fill` | `settings` |

  Selected-tab tint is `colors.tint`.

## Review Focus

1. **Language change while on the Settings tab:** the tab labels and the Settings header title switch to Greek at once, without leaving the tab. (Task 2 test.)
2. **Back button on a reminder opened from Home** reads "Reminders" (the Home title), not "Back" or "(tabs)". (Task 1 test.)
3. **The sign-in card's button** switches to the Settings tab instead of pushing a second Settings screen on top of the tabs. (Task 3 test.)
4. **Notification tap while on the History tab** opens the reminder over the tabs. Back returns to History. (Task 5 E2E.)
5. **The + button and the last Home row** are never covered by the tab bar on the iPhone SE at default and largest text. (Task 4 screenshots.)

---

### Task 1: Shared stack options and the back title through the tabs

**Files:**
- Create:
  - `src/navigation/use-stack-screen-options.ts`
  - `src/navigation/TabStack.tsx`
- Modify:
  - `src/navigation/AppStack.tsx`
  - `src/navigation/stack-titles.ts`
- Test:
  - `src/navigation/__tests__/stack-titles.test.ts`
  - `src/navigation/__tests__/TabStack.test.tsx`

**Interfaces:**
- Produces:
  - `useStackScreenOptions(): (args: { route: { name: string; key: string } }) => NativeStackNavigationOptions`. This is the per-screen options function now inline in AppStack: title, back title, colours, status bar, header title style.
  - `TabStack = ({ titleKey }: { titleKey: string }) => JSX.Element`. A `Stack` using `useStackScreenOptions()`, plus `title: t(titleKey)` for its only screen.
  - `StackRouteName` now includes `'(tabs)'`.
  - `backTitle(state, routeKey, t)` returns the focused tab's title when the route below is `(tabs)`.

- [ ] **Step 1: Write failing tests in `stack-titles.test.ts`**

```ts
it('uses the focused tab title when the screen below is the tabs group', () => {
  const state = { routes: [
    { key: 'tabs-1', name: '(tabs)', state: { index: 1, routes: [{ key: 'h', name: 'index' }, { key: 'hi', name: 'history' }] } },
    { key: 'rem-1', name: 'reminder/[id]/index' },
  ] };
  expect(backTitle(state, 'rem-1', t)).toBe(en.screens.history);
});
it('falls back to the Home title when the tabs group has no nested state yet', () => {
  const state = { routes: [{ key: 'tabs-1', name: '(tabs)' }, { key: 'rem-1', name: 'reminder/[id]/index' }] };
  expect(backTitle(state, 'rem-1', t)).toBe(en.home.title);
});
```

- [ ] **Step 2: Run them and see them fail**
  Run: `npx jest src/navigation/__tests__/stack-titles.test.ts`. Expect both new cases to FAIL, getting `undefined`.

- [ ] **Step 3: Implement**
  - In `stack-titles.ts`, extend `NavState` routes with optional `state.index`.
  - When `below.name === '(tabs)'`, return `screenTitle(focusedTabName, t)`:
    - `focusedTabName` = `below.state.routes[below.state.index ?? 0].name`, or `'index'` when there's no state.
    - Map the tab names `index` → `home.title`, `history` → `screens.history` and `settings` → `screens.settings` (they're already in `TITLE_KEYS`).
  - Move AppStack's `screenOptions` function into `useStackScreenOptions`. AppStack calls it.

- [ ] **Step 4: Write `TabStack.test.tsx`**
  Render `TabStack titleKey="screens.settings"` through `renderRouter({ '_layout': () => <TabStack titleKey="screens.settings" />, index: () => <Text>body</Text> })`. Assert the header shows `en.screens.settings`. Then run `setLanguage('el')` and assert `el.screens.settings` shows. Implement `TabStack` so it passes.

- [ ] **Step 5: Run it**
  Run: `npx jest src/navigation`. Expect PASS.

- [ ] **Step 6: Commit**
  `git commit -m "refactor(navigation): shared stack options; back title reads through the tabs group"`

### Task 2: The tabs group and moved routes

**Files:**
- Create:
  - `src/app/(tabs)/_layout.tsx`, which exports `AppTabs`
  - `src/navigation/AppTabs.tsx`
  - `src/app/(tabs)/history/_layout.tsx`
  - `src/app/(tabs)/settings/_layout.tsx`
- Move:
  - `src/app/index.tsx` → `src/app/(tabs)/index.tsx`
  - `src/app/history.tsx` → `src/app/(tabs)/history/index.tsx`
  - `src/app/settings.tsx` → `src/app/(tabs)/settings/index.tsx`
- Modify:
  - `src/navigation/AppStack.tsx`
  - `src/navigation/constants.ts`
  - `en.json`, `el.json`
  - `src/__tests__/app-layout.test.tsx`, `app-header-language.test.tsx`, `app-large-text.test.tsx`, `app-status-bar.test.tsx` (route maps)

**Interfaces:**
- Consumes: `TabStack` from Task 1.
- Produces:
  - `AppTabs = () => JSX.Element`. NativeTabs with triggers `index`, `history` and `settings`, in that order. Labels come from `t('tabs.home')`, `t('tabs.history')` and `t('tabs.settings')`. `tintColor = colors.tint`, `backgroundColor = colors.background`. Icons are per the Global Constraints table.
  - `TAB_ICONS` lives in `src/navigation/constants.ts`.

- [ ] **Step 1: Add strings**

  | Key | en | el |
  |---|---|---|
  | `tabs.home` | "Home" | "Αρχική" |
  | `tabs.history` | "History" | "Ιστορικό" |
  | `tabs.settings` | "Settings" | "Ρυθμίσεις" |

  `src/i18n/__tests__` checks that the key sets match. Run it.

- [ ] **Step 2: Update the route maps in the four app tests**
  - New map: `'(tabs)/_layout': TabsLayout`, `'(tabs)/index': Home`, `'(tabs)/history/_layout'`, `'(tabs)/history/index'`, `'(tabs)/settings/_layout'`, `'(tabs)/settings/index'`, plus the reminder routes.
  - Add to `app-layout.test.tsx`:

```ts
it('shows the three tabs with translated labels and switches language in place', async () => {
  const r = await renderRouter(routes, { initialUrl: '/settings' });
  expect(await r.findByText(en.tabs.home)).toBeTruthy();
  expect(r.getByText(en.tabs.history)).toBeTruthy();
  act(() => updateSettings({ language: 'el' }));
  expect(await r.findByText(el.tabs.settings)).toBeTruthy();
  expect(r).toHavePathname('/settings');
});
it('keeps the old URLs', async () => {
  for (const url of ['/', '/history', '/settings']) {
    const r = await renderRouter(routes, { initialUrl: url });
    expect(r).toHavePathname(url);
  }
});
```

  If `NativeTabs` doesn't render its labels in Jest (native view), add a manual mock in `jest.setup` for `expo-router/native-tabs`. It renders each `Trigger`'s `Label` text and the focused child, delegating navigation to expo-router's JS `Tabs`. Note the mock in the commit message.

- [ ] **Step 3: Run them and see them fail**
  Run: `npx jest src/__tests__`. Expect FAIL (no `(tabs)` routes yet).

- [ ] **Step 4: Implement**
  1. Move the three route files, then create the tab layouts. History and Settings use `<TabStack titleKey="screens.history|settings" />`.
  2. Build `AppTabs`.
  3. In `AppStack`, replace the `index`, `history` and `settings` screens with `<Stack.Screen name="(tabs)" options={{ headerShown: false }} />`.
  4. Remove `history` and `settings` from `StackRouteName`/`TITLE_KEYS` only if nothing still uses them. Task 1's tab mapping does use them, so keep the keys.

- [ ] **Step 5: Run the checks**
  Run: `npx jest && npx tsc --noEmit && npx expo lint`. Expect everything to PASS.

- [ ] **Step 6: Commit**
  `git commit -m "feat(navigation): native bottom tabs for Home, History and Settings"`

### Task 3: Home without its header buttons

**Files:**
- Modify:
  - `src/features/home/components/HomeHeader.tsx`, `HomeHeader.styles.ts`, `HomeHeaderContainer.tsx`, `constants.ts`
  - `src/features/home/HomeScreen.tsx`
  - `src/features/home/home-navigation.ts`
  - `en.json`, `el.json`
- Delete: `src/features/home/components/HeaderButton.tsx`
- Test: `src/features/home/__tests__/HomeScreen.test.tsx` and its HomeHeader tests

**Interfaces:**
- Produces:
  - `HomeHeaderProps` loses `onHistory` and `onSettings`.
  - `openSettings = () => router.navigate('/settings')`. It switches tabs and never pushes.
  - `openHistory` is deleted.
  - The `STACK_AT_SCALE`, `buttons` and `buttonsStacked` styles are deleted.
  - The `a11y.openHistory` / `a11y.openSettings` strings are deleted from both locales.

- [ ] **Step 1: Write failing tests**
  - `HomeScreen` renders no element labelled `en.a11y.openHistory` or `en.a11y.openSettings`.
  - In an app-level test, pressing the sign-in card's "Sign in" from `/` ends with pathname `/settings`, and the root stack has one route (`(tabs)`). Assert this with `r.getRouterState()?.routes.length === 1`.

- [ ] **Step 2: Run them and see them fail**
  Run: `npx jest src/features/home src/__tests__/app-layout.test.tsx`. Expect FAIL.

- [ ] **Step 3: Implement the removals and the `navigate` change listed above.** The title row keeps its mark-lift behaviour.

- [ ] **Step 4: Run the checks**
  Run: `npx jest && npx tsc --noEmit && npx expo lint`. Expect PASS. Then search: `grep -rn "openHistory\|HeaderButton" src`, which must print nothing.

- [ ] **Step 5: Commit**
  `git commit -m "feat(home): History and Settings live in tabs; drop the header buttons"`

### Task 4: The + button and list padding clear the tab bar

**Files:**
- Modify:
  - `src/features/home/components/constants.ts`
  - `src/features/home/HomeScreen.tsx`
- Create: `src/features/home/tab-bar-clearance.ts`
- Test: `src/features/home/__tests__/tab-bar-clearance.test.ts`

**Interfaces:**
- Produces:
  - `TAB_BAR_CLEARANCE: { ios: number; android: number }`, in points, in constants.
  - `tabBarClearance(os: 'ios' | 'android' | string, bottomInset: number): number`. Returns the distance from the screen bottom to the bottom of the + button.
  - Home's list `paddingBottom` becomes `tabBarClearance(...) + 120`.

- [ ] **Step 1: Measure first**
  1. Build a Release simulator app of Tasks 1–3, following the expo-app-release skill §1 (ad-hoc signed), and install it on the iPhone SE and iPhone 17.
  2. Screenshot Home with 10+ reminders at `large` and `accessibility-extra-large`. Read each image.
  3. Note the tab bar's top edge in points.
  4. Pick `TAB_BAR_CLEARANCE` so the + button's bottom sits `space.lg` above the bar on both devices.

  The bar's height comes from the safe area of a screen inside NativeTabs. Check whether `useSafeAreaInsets().bottom` inside the tab already includes the bar. If it does, the constant is just `space.lg` and the function returns `bottomInset + space.lg`. Record which in a comment.

- [ ] **Step 2: Write the test**
  `tabBarClearance('ios', 34)` and `tabBarClearance('android', 0)` equal the measured values. A different OS string falls back to the Android value.

- [ ] **Step 3: Implement, rebuild the JS bundle** (`ios-swap-bundle.sh`) **and re-screenshot both devices at both sizes.**
  - The + button must not overlap the bar.
  - The last row must scroll fully above the + button.
  - Read every screenshot.

- [ ] **Step 4: Run the checks**
  Run: `npx jest && npx tsc --noEmit && npx expo lint`. Expect PASS.

- [ ] **Step 5: Commit**
  `git commit -m "fix(home): add button and list clear the tab bar"`

### Task 5: E2E flows for tabs, and the full device pass

**Files:**
- Modify:
  - `.maestro/e2e/05-detail.yaml`, `06-history.yaml`, `07-settings.yaml`, `08-dark-greek-tour.yaml`
  - `.maestro/e2e/sub/set-theme-lang.yaml`
  - `.maestro/e2e/plan6-final-tour.yaml`
- Create: `.maestro/e2e/09-tabs.yaml`, added to `suite.sh` after 08.

- [ ] **Step 1: Update the flows**
  - Replace `"Open history"` with `"History"` (the tab) and `"Open settings"` with `"Settings"`. In Greek, use `"Ιστορικό"` and `"Ρυθμίσεις"`.
  - Waits on `"Open settings"` as a Home marker become waits on `"Reminders"` (the Home title).

- [ ] **Step 2: Write `09-tabs.yaml`**
  1. Cold launch, then tap **History**: the History header is visible.
  2. Tap **Settings**, then **Home**: the Home title is visible.
  3. Add a reminder from Home, open it, go back: still on the Home tab.
  4. On **History**, tap a history row if one exists. The reminder opens over the tabs with no tab bar visible. Back returns to History.
  5. Switch the language to Ελληνικά in Settings: the tab labels read "Αρχική", "Ιστορικό" and "Ρυθμίσεις" without leaving the tab. Switch back to English.

- [ ] **Step 3: Run the whole suite**
  Run `.maestro/e2e/suite.sh <udid> <label>` on the SE and the iPhone 17 release builds, in the background. Every line must be `rc=0`. Read the screenshots of 09-tabs and of any flow that changed.

- [ ] **Step 4: Large text, dark mode and Greek screenshots**
  Shoot Home, History and Settings on the SE at `large` and `accessibility-extra-large`, in light and dark, in EN and EL. Read them all. Labels must not be cut, and the + button must not overlap the bar. Restore `large` afterwards.

- [ ] **Step 5: Commit**
  `git commit -m "test(e2e): tabs flow; flows use the tab bar"`

## Self-review notes

- **Spec coverage:**
  - §7.1: the tabs, the removed header buttons and the + button clearance are covered by Tasks 2–4.
  - Pushed screens and sheets stay at root (Task 2 AppStack).
  - Deep links keep their paths (Task 2 "keeps the old URLs" test, and Task 5 step 2.4).
  - The Notes tab, its + button and everything else in spec §9 steps 2–4 belong to plans 8–10.
- **Performance:** tab switching gets no separate metric in this plan. The spec's ≥ 100 notes test belongs to plan 8. Task 5's suite run covers regressions.
