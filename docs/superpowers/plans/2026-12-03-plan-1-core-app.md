# Plan 1: Core App (local-only, notifications) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A fully usable reminder app on iPhone and Android with no account: add/edit/delete one-time and repeating reminders, Home ("Next up" + Today/Tomorrow/Later), History, Settings, notifications with Done/Snooze actions, EN/EL, light/dark, centralized design tokens, Sentry.

**Architecture:** MVVM. Pure domain logic (`src/domain`) → repositories over a minimal `Db` interface backed by `expo-sqlite` (`src/data`) → use-case service + alert scheduler (`src/services`) → per-screen ViewModel hooks (`src/features/*`) → thin Expo Router screens (`src/app`). All visual values come from `src/theme`. Alarm mode is **gated off** in this plan (`isAlarmSupported() === false`); Plan 2 adds the native alarm engine behind the same scheduler port.

**Tech Stack:** Expo SDK 58, RN 0.88, React 19.3, Expo Router (Stack + `formSheet`), expo-sqlite (+ `expo-sqlite/kv-store`), expo-notifications, expo-localization + i18next/react-i18next, expo-crypto, expo-haptics, expo-glass-effect, react-native-gesture-handler (ReanimatedSwipeable), Reanimated 4, @shopify/flash-list, @react-native-community/datetimepicker, @expo-google-fonts/manrope + expo-font, @sentry/react-native, jest-expo + @testing-library/react-native, better-sqlite3 (tests only).

**Spec:** `docs/superpowers/specs/2026-12-03-reminder-app-design.md`

**Later plans (not here):** Plan 2: alarm engine (`modules/alarm-engine`, iOS AlarmKit first, then Android full-screen) + "Both" mode. Plan 3: Firebase project via CLI, Apple/Google sign-in, sync, account deletion, sign-in nudge card. Plan 4: privacy policy on GitHub Pages, EAS profiles, store submission (iOS first).

## Global Constraints

- Follow `AGENTS.md`: read Expo **v58** docs (`https://docs.expo.dev/versions/v58.0.0/…`) before using any Expo API; install every package with `npx expo install <pkg>` (dev deps: `npx expo install <pkg> -- --save-dev`); never touch `ios/`/`android/`; configure native via `app.json` + config plugins.
- Done = `npx expo lint`, `npx tsc --noEmit`, `npm test` all clean.
- TypeScript `strict`, no `any`, typed routes.
- **try/catch only at I/O boundaries** (native module calls, SQLite open/migrate, notification response handling). Domain functions never throw for expected cases.
- **No hex/rgb literals or font-family names outside `src/theme/`** (ESLint-enforced, Task 1).
- **No user-facing string literals in components**; all copy via i18n keys, EN + EL.
- Font: **Manrope** 500/600/700/800; times/countdowns use tabular numbers.
- Key colour: systemOrange `#FF9500` light / `#FF9F0A` dark. Alarm = systemRed `#FF3B30`/`#FF453A`, notification = systemBlue `#007AFF`/`#0A84FF`, repeat = systemPurple `#AF52DE`/`#BF5AF2`, done = systemGreen `#34C759`/`#30D158`.
- Backgrounds: iOS light `#F2F2F7` / card `#FFFFFF`; iOS dark `#000000` / card `#1C1C1E`; Android dark `#121212` / card `#1E1E1E`. Android = same brand identity, no Material You.
- Text contrast ≥ 4.5:1 against its background (tested, Task 2). Touch targets ≥ 44pt.
- Repeating reminders follow **device-local wall-clock time**.
- Reminder titles/notes never sent to Sentry.
- iOS pending-notification cap 64 → schedule at most **48** at a time.

## Review Focus

1. **Done/Snooze tapped on a notification while the app is killed** → the occurrence must be updated next time JS runs (handled via `getLastNotificationResponse` on startup, idempotently). Test in Task 8.
2. **DST / time-zone change** → a daily 09:00 reminder still fires at 09:00 local after the clock change; the alert plan is rebuilt on app foreground. Test in Task 4 (Europe/Athens DST 2027-03-28) and Task 8 (foreground rebuild).
3. **Month-end recurrence** → monthly on day 31 fires on the last day of shorter months (Feb 28/29, Apr 30). Test in Task 4.
4. **App opened after a long absence** → a daily reminder last seen 7 days ago shows one row on Home (days 0–6 `missed` in History, today's occurrence pending/overdue), and the alert plan stays ≤ 48. Tests in Tasks 5 and 8.
5. **Editing a reminder's time** → the old notification is cancelled and the new one scheduled; no ghost alerts. Test in Task 8.

---

## File Structure

```
src/
  theme/            palette.ts colors.ts typography.ts spacing.ts radii.ts shadows.ts motion.ts fonts.ts contrast.ts ThemeProvider.tsx index.ts
  i18n/             index.ts format.ts locales/en.json locales/el.json
  domain/           types.ts ids.ts recurrence.ts occurrence-rules.ts home.ts history.ts quick-times.ts alert-plan.ts
  data/db/          types.ts open.ts migrations.ts
  data/             reminder-repository.ts occurrence-repository.ts settings.ts changes.ts use-live-query.ts
  services/         reminder-service.ts alert-scheduler.ts notification-scheduler.ts notification-responses.ts telemetry.ts app-services.tsx
  features/home/       use-home-view-model.ts components/{NextUpCard,Countdown,ReminderRow,SectionHeader,AddButton,EmptyState}.tsx
  features/edit/       use-edit-reminder-view-model.ts components/{TimeChips,AlertModePicker,RepeatPicker,SnoozePicker}.tsx
  features/detail/     use-reminder-detail-view-model.ts
  features/history/    use-history-view-model.ts
  features/settings/   use-settings-view-model.ts
  components/       Text.tsx Screen.tsx Card.tsx Pressable.tsx Icon.tsx (themed primitives only)
  hooks/            use-now.ts
  app/              _layout.tsx index.tsx history.tsx settings.tsx reminder/new.tsx reminder/[id]/index.tsx reminder/[id]/edit.tsx
test/support/       node-db.ts fixtures.ts
```

Template files removed in Task 1: `src/app/explore.tsx`, `src/components/{animated-icon*,app-tabs*,external-link,hint-row,themed-*,web-badge,ui/collapsible}.tsx`, `src/hooks/use-color-scheme*.ts`, `src/hooks/use-theme.ts`, `src/constants/theme.ts`, `src/global.css`, `scripts/reset-project.js`.

---

### Task 1: Tooling, test runner, lint guardrails, template cleanup

**Files:**
- Modify: `package.json`, `app.json`, `tsconfig.json`
- Create: `jest.config.js`, `jest.setup.ts`, `eslint.config.js`, `test/smoke.test.ts`
- Delete: template files listed above; replace `src/app/_layout.tsx` and `src/app/index.tsx` with minimal placeholders

**Interfaces:**
- Produces: `npm test` (jest-expo preset; `process.env.TZ = 'Europe/Athens'` assigned at the top of `jest.config.js` so workers inherit it), path alias `@/*` → `src/*` and `@test/*` → `test/*` in Jest `moduleNameMapper` and tsconfig.

- [ ] **Step 1:** `git checkout -b feat/plan-1-core-app` (from `design/reminder-app`).
- [ ] **Step 2:** Install: `npx expo install jest-expo jest @types/jest @testing-library/react-native better-sqlite3 @types/better-sqlite3 -- --save-dev`. Add scripts `"test": "jest"`, `"typecheck": "tsc --noEmit"`.
- [ ] **Step 3:** Delete template files; minimal `_layout.tsx` (`<Stack />`) and `index.tsx` (placeholder view, no literals beyond a `null` render).
- [ ] **Step 4:** `eslint.config.js` extends `eslint-config-expo/flat` and adds, for `src/**` **except** `src/theme/**`:
  - `no-restricted-syntax` on `Literal[value=/^#([0-9a-fA-F]{3,8})$/]` and `Literal[value=/^rgba?\\(/]` → "Use theme tokens".
  - `no-restricted-syntax` on `Property[key.name='fontFamily']` → "Use typography tokens".
- [ ] **Step 5:** Write `test/smoke.test.ts`: `expect(new Date(2027, 0, 1).getTimezoneOffset()).toBe(-120)` (proves TZ=Europe/Athens).
- [ ] **Step 6:** Run `npm test` → PASS; `npx expo lint` → no errors; `npx tsc --noEmit` → no errors. Add a temporary `const c = '#fff'` in `src/app/index.tsx`, confirm lint error, remove it.
- [ ] **Step 7:** Commit `chore: test runner, lint guardrails, remove template`.

### Task 2: Design tokens and theme provider

**Files:**
- Create: `src/theme/{palette,colors,typography,spacing,radii,shadows,motion,fonts,contrast,ThemeProvider,index}.ts(x)`, `src/components/{Text,Screen,Card,Pressable,Icon}.tsx`
- Test: `src/theme/__tests__/colors.test.ts`, `src/theme/__tests__/contrast.test.ts`

**Interfaces:**
- Produces:
  - `type ColorRole = 'tint' | 'onTint' | 'background' | 'card' | 'cardPressed' | 'text' | 'textMuted' | 'separator' | 'alarm' | 'notification' | 'repeat' | 'done' | 'overdue' | 'heroBackground' | 'onHero' | 'onHeroMuted' | 'chipAlarmBg' | 'chipNotificationBg' | 'chipRepeatBg'`
  - `type Scheme = 'light' | 'dark'`; `getColors(scheme: Scheme, opts: { platform: 'ios' | 'android'; highContrast: boolean }): Record<ColorRole, string>`
  - `typography: Record<'largeTitle' | 'title' | 'headline' | 'body' | 'callout' | 'caption' | 'overline' | 'countdown', TextStyle>`: sizes 34/800, 22/700, 17/700, 16/500, 14/600, 12/600, 11/800 (letterSpacing 0.6), 34/800 with `fontVariant: ['tabular-nums']`.
  - `space` (`xs 4, sm 8, md 12, lg 16, xl 24, xxl 32`), `radii` (`sm 8, md 14, lg 20, pill 999`), `shadows.card`, `shadows.floating`, `motion` (`fast 150, normal 250, spring { damping 18, stiffness 220 }`).
  - `contrastRatio(fg: string, bg: string): number` (WCAG relative luminance).
  - `ThemePreference = 'system' | 'light' | 'dark'`; `<ThemeProvider preference>`; `useTheme(): { scheme; colors; typography; space; radii; shadows; motion }`.
  - Primitives: `<Text variant="body" color="textMuted">`, `<Card>`, `<Screen>`, `<Pressable>` (ripple on Android, opacity on iOS), `<Icon name>` (expo-symbols on iOS, fallback glyph elsewhere).
- Values: palette per Global Constraints. `onTint` is **dark ink `#1C1C1E`** (white on systemOrange is 2.2:1 and fails contrast). `textMuted` light `#6C6C70`, dark `#AEAEB2`. `overdue` = alarm red. `heroBackground` = tint.

- [ ] **Step 1: Write failing tests**
  - `colors.test.ts`: for every scheme × platform × highContrast, every `ColorRole` key is defined; `getColors('light',{platform:'ios',highContrast:false}).tint === '#FF9500'`; dark tint `'#FF9F0A'`; android dark `background === '#121212'`; iOS dark `background === '#000000'`.
  - `contrast.test.ts`: `contrastRatio('#000000','#FFFFFF')` ≈ 21; for every combo: `text` and `textMuted` vs `background` and `card` ≥ 4.5; `onTint` vs `tint` ≥ 4.5; `onHero` vs `heroBackground` ≥ 4.5.
- [ ] **Step 2:** `npm test -- src/theme` → FAIL (modules missing).
- [ ] **Step 3:** Implement tokens, `contrastRatio`, `ThemeProvider` (resolves `system` via `useColorScheme()`, high contrast via `AccessibilityInfo.isHighContrastEnabled` where available, platform via `Platform.OS`), and primitives. Fonts: `npx expo install expo-font @expo-google-fonts/manrope`; embed via the `expo-font` config plugin in `app.json`; `fonts.ts` exports `fontFamily` map per weight (the **only** place font names appear).
- [ ] **Step 4:** `npm test -- src/theme` → PASS; lint + tsc clean.
- [ ] **Step 5:** Commit `feat(theme): design tokens, contrast-checked palette, themed primitives`.

### Task 3: i18n (EN/EL) and formatting

**Files:**
- Create: `src/i18n/index.ts`, `src/i18n/format.ts`, `src/i18n/locales/en.json`, `src/i18n/locales/el.json`
- Test: `src/i18n/__tests__/locales.test.ts`, `src/i18n/__tests__/format.test.ts`

**Interfaces:**
- Produces: `LanguagePreference = 'system' | 'en' | 'el'`; `initI18n(pref: LanguagePreference): void`; `setLanguage(pref): void`; `resolveLanguage(pref, deviceLanguageCode: string | null): 'en' | 'el'` (anything not `el` → `en`); `useT()` (re-export of `useTranslation().t`).
- `format.ts`: `formatTime(ts: number, lang, uses24h: boolean): string`; `formatDayHeader(ts: number, lang): string` (weekday short + day + month short via `Intl.DateTimeFormat`); `formatCountdown(ms: number, t): string` ("in 1h 24m" / "σε 1ώ 24λ"; < 1 min → "now"/"τώρα"); `formatRelativeDay(ts, now, lang, t): string` ("Today"/"Tomorrow"/weekday date).

- [ ] **Step 1: Write failing tests**
  - `locales.test.ts`: the flattened key sets of `en.json` and `el.json` are identical; no value is empty.
  - `format.test.ts`: `resolveLanguage('system','el') === 'el'`, `resolveLanguage('system','de') === 'en'`; `formatTime(Date(2026,11,3,18,0), 'en', true) === '18:00'`; `formatTime(…, 'en', false)` matches `/6:00\sPM/`; `formatDayHeader(Date(2026,11,3), 'el')` contains `'Δεκ'`; `formatCountdown(84*60_000, t_en) === 'in 1h 24m'`, `formatCountdown(30_000, t_en) === 'now'`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** `npx expo install expo-localization i18next react-i18next`. Implement. Seed keys used by later tasks (home.title, home.today, home.tomorrow, home.later, home.nextUp, home.empty, actions.done, actions.snooze, actions.plus10, actions.edit, actions.delete, actions.skipThisOne, actions.deleteReminder, actions.stopRepeating, actions.add, actions.cancel, edit.*, repeat.*, alertMode.*, history.*, settings.*, notification.done, notification.snooze, countdown.*, a11y.*). Greek copy written by the implementer, natural not literal.
- [ ] **Step 4:** Run → PASS. Commit `feat(i18n): EN/EL resources and locale-aware formatting`.

### Task 4: Domain types and recurrence

**Files:**
- Create: `src/domain/types.ts`, `src/domain/ids.ts`, `src/domain/recurrence.ts`
- Test: `src/domain/__tests__/recurrence.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  export type AlertMode = 'alarm' | 'notification' | 'both';
  export type SnoozeMinutes = 5 | 10 | 15 | 30;
  export type TimeOfDay = { hour: number; minute: number };
  export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday
  export type Recurrence =
    | { kind: 'daily'; time: TimeOfDay }
    | { kind: 'weekdays'; time: TimeOfDay }                       // Mon–Fri
    | { kind: 'weekly'; days: Weekday[]; time: TimeOfDay }        // ≥1 day
    | { kind: 'monthly'; dayOfMonth: number; time: TimeOfDay }    // 1–31, clamps to month end
    | { kind: 'everyNDays'; interval: number; time: TimeOfDay };  // "Custom days": 2–30
  export type Schedule = { type: 'once'; dueAt: number } | { type: 'repeat'; rule: Recurrence; startsAt: number };
  export type ReminderStatus = 'active' | 'completed' | 'stopped';
  export type Reminder = { id: string; title: string; note: string | null; alertMode: AlertMode; schedule: Schedule;
    snoozeMinutes: SnoozeMinutes; status: ReminderStatus; createdAt: number; updatedAt: number; deletedAt: number | null };
  export type OccurrenceStatus = 'pending' | 'done' | 'missed' | 'skipped';
  export type Occurrence = { id: string; reminderId: string; scheduledAt: number; fireAt: number; status: OccurrenceStatus;
    snoozeCount: number; completedAt: number | null; updatedAt: number; deletedAt: number | null };
  ```
- `ids.ts`: `newId(): string` (expo-crypto `randomUUID`); `occurrenceId(reminderId: string, scheduledAt: number): string` → `` `${reminderId}@${scheduledAt}` `` (deterministic, so sync in Plan 3 never duplicates).
- `recurrence.ts`: `nextTimes(schedule: Schedule, after: number, count: number): number[]` returns up to `count` epoch-ms times strictly `> after`, ascending; `once` → `[dueAt]` if `dueAt > after` else `[]`; repeats never before `startsAt`; built with local-time `Date` setters (wall-clock).

- [ ] **Step 1: Write failing tests** (TZ = Europe/Athens):
  - daily 09:00 from 2026-12-03 10:00 → first = 2026-12-04 09:00, count 3 consecutive days.
  - weekdays 08:00 from Fri 2026-12-04 09:00 → Mon 12-07, Tue 12-08.
  - weekly days [1,3] 07:30 from Tue 2026-12-01 08:00 → Wed 12-02 07:30, Mon 12-07 07:30.
  - monthly 31 from 2027-01-31 10:00 → 2027-02-28, 2027-03-31, 2027-04-30 (each at time); monthly 29 in 2028 → 2028-02-29.
  - everyNDays 3, startsAt 2026-12-01 09:00 → 12-04, 12-07 from after=12-01 10:00.
  - **DST:** daily 09:00 across 2027-03-28 → both 03-27 and 03-28 results have `getHours() === 9`; and across 2027-10-31.
  - once: `nextTimes({type:'once',dueAt:X}, X-1, 5)` → `[X]`; `after = X` → `[]`.
  - `occurrenceId('r1', 1000) === 'r1@1000'`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** `npx expo install expo-crypto`; implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(domain): reminder types and wall-clock recurrence`.

### Task 5: Domain rules (occurrences, Home, History, quick times, alert plan)

**Files:**
- Create: `src/domain/occurrence-rules.ts`, `src/domain/home.ts`, `src/domain/history.ts`, `src/domain/quick-times.ts`, `src/domain/alert-plan.ts`
- Test: one test file per module under `src/domain/__tests__/`

**Interfaces:**
- Consumes: Task 4 types, `nextTimes`, `occurrenceId`.
- Produces:
  - `occurrence-rules.ts`:
    - `snooze(o: Occurrence, minutes: SnoozeMinutes, now: number): Occurrence` → `fireAt = now + minutes*60000`, `snoozeCount + 1`, `updatedAt = now`.
    - `complete(o, now)` → `status 'done'`, `completedAt = now`; `skipOccurrence(o, now)` → `'skipped'`.
    - `reconcileReminder(r: Reminder, existing: Occurrence[], now: number): { upserts: Occurrence[]; reminder: Reminder }`: **the single rule that keeps exactly one pending row per active reminder.** Idempotent.
      - `once`: ensure the occurrence at `dueAt` exists; if it is `done` → reminder `status 'completed'`.
      - `repeat` (status `active`): let `cursor` = latest existing occurrence's `scheduledAt` (or `startsAt − 1` if none). Walk `t` over `nextTimes(schedule, cursor, …)` while `t <= now`, materializing each; every materialized/pending occurrence whose following scheduled time is `<= now` becomes `missed` (backfill capped at the most recent **30** periods). The last period `<= now` stays `pending` (overdue). If no pending remains (last one done/skipped), create the next time `> now`.
      - `stopped`/`completed`/deleted: no new occurrences; their pending ones are left untouched for Home to ignore.
  - `home.ts`: `type HomeItem = { reminder: Reminder; occurrence: Occurrence }`; `buildHome(items: HomeItem[], now: number): { nextUp: HomeItem | null; today: HomeItem[]; tomorrow: HomeItem[]; later: HomeItem[] }`: `nextUp` = pending with smallest `fireAt > now`; it is excluded from the lists. `today` = overdue pending (fireAt ≤ now, ascending) first, then upcoming today ascending, then items `done` with `completedAt` today (faded) last. Done items from previous days excluded.
  - `history.ts`: `type HistoryFilter = 'all' | 'done' | 'missed'`; `buildHistory(items: HomeItem[], filter, query: string, now): { dayStart: number; items: HomeItem[] }[]`: non-pending occurrences, newest first, grouped by local day, `query` case/diacritic-insensitive match on title (so "καφε" matches "Καφές"); `HISTORY_RETENTION_DAYS = 90`; `isPrunable(o, now): boolean`.
  - `quick-times.ts`: `type QuickTimeKey = 'in30' | 'in1h' | 'tonight' | 'tomorrowEvening' | 'tomorrowMorning'`; `quickTimes(now): { key: QuickTimeKey; at: number }[]` → in30, in1h, tonight 20:00 (**or** `tomorrowEvening` 20:00 when now ≥ 20:00), tomorrowMorning 09:00.
  - `alert-plan.ts`: `type PlannedAlert = { id: string; reminderId: string; occurrenceScheduledAt: number; fireAt: number; title: string; body: string | null; mode: AlertMode }`; `MAX_PLANNED_ALERTS = 48`, `PER_REMINDER_LOOKAHEAD = 8`; `buildAlertPlan(items: HomeItem[], reminders: Reminder[], now: number, alarmSupported: boolean): PlannedAlert[]`: the pending occurrence (`fireAt > now`) plus up to `PER_REMINDER_LOOKAHEAD − 1` future scheduled times per active repeating reminder (ids via `occurrenceId`), sorted by `fireAt`, truncated to 48; when `!alarmSupported`, `mode` is coerced to `'notification'`.

- [ ] **Step 1: Write failing tests** covering:
  - snooze twice → `snoozeCount 2`, `fireAt = now+10min` (snoozeMinutes 10).
  - **7-day absence:** daily 09:00 reminder with a pending occurrence at day 0, `now` = day 7 10:00 → days 0–6 `missed` (7 rows), one `pending` at day 7 09:00 (overdue); a second call returns no upserts. 60-day absence → at most 30 missed rows.
  - once reminder done → reminder `completed`; stopped reminder → no upserts.
  - `buildHome`: nextUp excluded from lists; overdue before upcoming; yesterday's done excluded; today's done last.
  - `buildHistory`: filter `missed` only returns missed; query `'καφε'` matches `'Καφές'`; groups newest first.
  - `quickTimes` at 19:59 contains `tonight` at 20:00 same day; at 20:01 contains `tomorrowEvening` at 20:00 next day.
  - `buildAlertPlan`: 10 daily reminders → length 48, sorted ascending; `alarmSupported=false` → every mode `'notification'`; completed/stopped excluded.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(domain): occurrence reconciliation, home/history/quick-time/alert-plan rules`.

### Task 6: SQLite storage and repositories

**Files:**
- Create: `src/data/db/types.ts`, `src/data/db/migrations.ts`, `src/data/db/open.ts`, `src/data/reminder-repository.ts`, `src/data/occurrence-repository.ts`, `src/data/settings.ts`, `src/data/changes.ts`, `test/support/node-db.ts`, `test/support/fixtures.ts`
- Test: `src/data/__tests__/repositories.test.ts`, `src/data/__tests__/settings.test.ts`

**Interfaces:**
- Produces:
  - `interface Db { execAsync(sql: string): Promise<void>; runAsync(sql: string, ...params: SQLiteBindValue[]): Promise<{ changes: number }>; getAllAsync<T>(sql: string, ...params: SQLiteBindValue[]): Promise<T[]>; getFirstAsync<T>(sql: string, ...params: SQLiteBindValue[]): Promise<T | null>; withTransactionAsync(fn: () => Promise<void>): Promise<void> }`; `expo-sqlite`'s `SQLiteDatabase` satisfies it structurally.
  - `migrate(db: Db): Promise<void>` using `PRAGMA user_version`; v1 tables: `reminders(id TEXT PK, title, note, alert_mode, schedule_json, snooze_minutes, status, created_at, updated_at, deleted_at)`, `occurrences(id TEXT PK, reminder_id, scheduled_at, fire_at, status, snooze_count, completed_at, updated_at, deleted_at)`; indexes on `occurrences(reminder_id)`, `occurrences(status, fire_at)`; `PRAGMA journal_mode = WAL`.
  - `openDatabase(): Promise<Db>` (`openDatabaseAsync('reminders.db')` + `migrate`); the only try/catch here reports to telemetry and rethrows.
  - `ReminderRepository(db)`: `listActive(): Promise<Reminder[]>`, `get(id): Promise<Reminder | null>`, `upsert(r: Reminder): Promise<void>`, `softDelete(id, now): Promise<void>`.
  - `OccurrenceRepository(db)`: `listForReminder(id)`, `listPending(): Promise<Occurrence[]>`, `listPast(sinceTs: number): Promise<Occurrence[]>`, `get(id)`, `upsertMany(os: Occurrence[])`, `pruneBefore(ts): Promise<number>` (hard-deletes non-pending older than ts).
  - `changes.ts`: `subscribe(listener: () => void): () => void`; `notifyChanged(): void`.
  - `settings.ts` (on `expo-sqlite/kv-store` sync API, JSON-encoded): `type Settings = { theme: ThemePreference; language: LanguagePreference; defaultAlertMode: AlertMode; defaultSnoozeMinutes: SnoozeMinutes; lastAlertMode: AlertMode | null }`; defaults `{ theme:'system', language:'system', defaultAlertMode:'alarm', defaultSnoozeMinutes:10, lastAlertMode:null }`; `getSettings(): Settings`; `updateSettings(patch: Partial<Settings>): void`; `useSettings(): Settings` (`useSyncExternalStore`). Unknown/corrupt stored values fall back to defaults.
  - `test/support/node-db.ts`: `createNodeDb(): Db` over in-memory `better-sqlite3`. `fixtures.ts`: `makeReminder(partial)`, `makeOccurrence(partial)`.

- [ ] **Step 1: Write failing tests** with `createNodeDb()`: migrate twice is a no-op (`user_version` 1); reminder round-trip preserves `schedule` deep-equal; `softDelete` hides from `listActive`; `upsertMany` updates an existing occurrence by id; `pruneBefore` deletes old `done`/`missed` but never `pending`. Settings: corrupt JSON in store → defaults (mock `expo-sqlite/kv-store` with an in-memory map in `jest.setup.ts`).
- [ ] **Step 2:** Run → FAIL. **Step 3:** `npx expo install expo-sqlite`; implement (row ↔ domain mapping functions private to each repository). **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(data): sqlite schema, repositories, settings store`.

### Task 7: Reminder service (use cases)

**Files:**
- Create: `src/services/alert-scheduler.ts` (port), `src/services/reminder-service.ts`
- Test: `src/services/__tests__/reminder-service.test.ts`

**Interfaces:**
- Consumes: Tasks 4–6.
- Produces:
  - `interface AlertScheduler { isAlarmSupported(): boolean; apply(plan: PlannedAlert[]): Promise<void> }`.
  - `type ReminderDraft = { title: string; note: string | null; alertMode: AlertMode; schedule: Schedule; snoozeMinutes: SnoozeMinutes }`.
  - `class ReminderService(deps: { reminders: ReminderRepository; occurrences: OccurrenceRepository; scheduler: AlertScheduler; clock: () => number })`:
    `create(d: ReminderDraft): Promise<Result<Reminder, 'emptyTitle'>>` (whitespace-only title → `{ ok:false, error:'emptyTitle' }`), `update(id, d): Promise<Result<Reminder,'emptyTitle'|'notFound'>>`, `markDone(occurrenceId)`, `snooze(occurrenceId)`, `skip(occurrenceId)`, `deleteReminder(id)`, `stopRepeating(id)`, `refresh()` (reconcile all + prune history + reschedule), `loadHomeItems(): Promise<HomeItem[]>`, `loadHistoryItems(): Promise<HomeItem[]>`, `get(id)`.
    Occurrence-targeting methods accept ids of **not-yet-materialized** future occurrences (parse `reminderId@scheduledAt`) and create them. Every mutation: reconcile that reminder → persist in one transaction → `scheduler.apply(buildAlertPlan(…))` → `notifyChanged()`. Updating a schedule deletes the reminder's future `pending` occurrences before reconcile. Repeated `markDone` on an already-done occurrence is a no-op.
  - `type Result<T, E> = { ok: true; value: T } | { ok: false; error: E }` in `src/domain/types.ts`.

- [ ] **Step 1: Write failing tests** with node DB + fake scheduler recording plans + fixed clock: create one-time → one pending occurrence and plan with 1 alert; empty title → `{ok:false,error:'emptyTitle'}`; markDone twice → same state, `notifyChanged` called; snooze increments count and plan `fireAt` moves; skip on daily → that occurrence skipped and a new pending one exists for the next day; update time → plan no longer contains the old time; stopRepeating → no pending, plan excludes it; markDone on `r@<future>` id creates and completes it; `refresh` prunes 91-day-old history.
- [ ] **Step 2:** FAIL → **Step 3:** implement → **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(services): reminder use cases with reconcile-then-schedule`.

### Task 8: Notification scheduler and responses

**Files:**
- Create: `src/services/notification-scheduler.ts`, `src/services/notification-responses.ts`
- Modify: `app.json` (expo-notifications plugin; Android channel config; iOS no background modes needed)
- Test: `src/services/__tests__/notification-scheduler.test.ts`, `src/services/__tests__/notification-responses.test.ts`

**Interfaces:**
- Consumes: `AlertScheduler`, `PlannedAlert`, `ReminderService`.
- Produces:
  - `NOTIFICATION_CATEGORY = 'reminder'`; actions `'done'` and `'snooze'` (both `opensAppToForeground: false`; titles from i18n, re-registered when language changes).
  - `createNotificationScheduler(): AlertScheduler`: `isAlarmSupported()` → `false` (Plan 2 replaces); `apply(plan)`: read `getAllScheduledNotificationsAsync()`, cancel identifiers not in plan **or** whose `fireAt`/title/body differ, schedule missing ones with `SchedulableTriggerInputTypes.DATE`, `identifier = alert.id`, `categoryIdentifier = 'reminder'`, `data = { occurrenceId }`, Android `channelId 'reminders'` (high importance). try/catch around the native calls only; failures go to telemetry.
  - `handleNotificationResponse(r: { actionIdentifier: string; notification: { request: { content: { data: unknown } } } }, service: ReminderService): Promise<'done' | 'snoozed' | 'opened' | 'ignored'>`: `'done'` → `markDone`, `'snooze'` → `snooze`, default tap → returns `'opened'` (caller navigates to `/reminder/[reminderId]`); malformed data → `'ignored'`.
  - `registerNotificationResponses(service, onOpen: (reminderId: string) => void): () => void`: subscribes `addNotificationResponseReceivedListener`, **and on start processes `getLastNotificationResponse()`**, de-duplicated by `notification.request.identifier + actionIdentifier` stored in kv-store (so the killed-app tap is applied exactly once). Also on `AppState` → `active`: `service.refresh()` (covers time-zone/DST change and missed reconciling).

- [ ] **Step 1: Write failing tests** (mock `expo-notifications`):
  - apply with empty schedule + plan of 2 → 2 `scheduleNotificationAsync` calls with `identifier` = alert ids and DATE triggers.
  - apply when an existing id has a different `fireAt` → cancelled then re-scheduled (Review Focus 5).
  - apply with a scheduled id not in plan → cancelled.
  - `handleNotificationResponse` with `actionIdentifier 'done'` → `service.markDone(occurrenceId)`; malformed → `'ignored'`.
  - registering twice with the same last response → `markDone` called once (Review Focus 1).
  - AppState change to `active` → `service.refresh` called (Review Focus 2).
- [ ] **Step 2:** FAIL → **Step 3:** `npx expo install expo-notifications`; implement. Permission request is **not** here (Task 11 asks in context). Set `setNotificationHandler` to show banners + sound while foregrounded. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(services): notification scheduling with Done/Snooze actions`.

### Task 9: App shell, routing, providers

**Files:**
- Create: `src/services/app-services.tsx`, `src/services/telemetry.ts` (no-op stub here; Sentry in Task 15)
- Modify: `src/app/_layout.tsx`, `app.json`
- Create routes: `src/app/index.tsx`, `history.tsx`, `settings.tsx`, `reminder/new.tsx`, `reminder/[id]/index.tsx`, `reminder/[id]/edit.tsx` (placeholders rendering their screen title via i18n)
- Test: `src/app/__tests__/layout.test.tsx`

**Interfaces:**
- Produces: `<AppServicesProvider>` opens DB (`SQLiteProvider` with `onInit={migrate}` and `useSuspense`), builds `ReminderService` + scheduler once, runs `service.refresh()` on mount, registers notification responses (navigate with `router.push('/reminder/' + id)`); `useServices(): { service: ReminderService }`; `telemetry.captureException(e: unknown, context?: Record<string,string>): void`.
- `_layout.tsx`: hold splash until fonts loaded + DB ready; providers order: GestureHandlerRootView → ThemeProvider(preference from settings) → I18n(language from settings) → AppServicesProvider → `Stack` with `reminder/new` and `reminder/[id]/edit` as `presentation: 'formSheet'` (`sheetAllowedDetents: [0.75, 1]`, grabber visible); large-title header on Home (iOS).

- [ ] **Step 1:** Test renders layout with mocked services; asserts Home placeholder title text from i18n is present.
- [ ] **Step 2:** FAIL → **Step 3:** implement → **Step 4:** PASS; `npx expo lint`, `npx tsc --noEmit` clean.
- [ ] **Step 5:** Build a dev client (`npx expo run:ios`) and verify the app launches to Home with Manrope rendering and dark mode switching. Commit `feat(app): shell, providers, routes`.

### Task 10: Home screen

**Files:**
- Create: `src/features/home/use-home-view-model.ts`, `src/features/home/components/{NextUpCard,Countdown,ReminderRow,SectionHeader,AddButton,EmptyState}.tsx`, `src/hooks/use-now.ts`, `src/data/use-live-query.ts`
- Modify: `src/app/index.tsx`
- Test: `src/features/home/__tests__/use-home-view-model.test.ts`, `src/features/home/__tests__/ReminderRow.test.tsx`

**Interfaces:**
- Consumes: `ReminderService.loadHomeItems/markDone/snooze/skip/deleteReminder`, `buildHome`, theme, i18n.
- Produces:
  - `useLiveQuery<T>(load: () => Promise<T>): { data: T | undefined }` (re-runs on `changes.subscribe`).
  - `useNow(intervalMs: number): number`.
  - `useHomeViewModel(): { nextUp; sections: { key: 'today'|'tomorrow'|'later'; items: HomeItem[] }[]; isEmpty: boolean; subtitle: string; onDone(occId); onSnooze(occId); onDelete(item) /* repeat → returns 'askSkipOrDelete' */; onSkip(occId); onDeleteReminder(id) }`. Lists recompute when the minute changes (`useNow(60_000)`), not every second.
  - `Countdown` owns its own `useNow(1000)` so only it re-renders each second.
- UI rules: large title "Reminders" + subtitle "Wed, 3 Dec · 4 today"; header buttons History (clock) and Settings (gear); `NextUpCard` (tint background, label with alert-mode icon, title, `Countdown`, time, "snoozed N×" when > 0, buttons Done / +N min / Edit); sections via FlashList with section-header items; `ReminderRow`: checkbox, title, meta (time · repeat label · "snoozed N×"), trailing icon chips (alarm/notification/repeat, icons always present), overdue time in `overdue` colour, today's done faded + strikethrough; `ReanimatedSwipeable`: right = Done (haptic success), left = Snooze / Delete; delete on repeating reminder opens an action sheet "Skip this one" / "Delete reminder"; small scale+check animation on Done (respect reduce-motion); `AddButton` uses `GlassView` when `isLiquidGlassAvailable()`, solid tint otherwise; `EmptyState` friendly copy + Add. All rows have accessibility labels and actions (`accessibilityActions` for done/snooze).

- [ ] **Step 1: Write failing tests**: VM with a fake service returning fixtures → `nextUp` excluded from sections, `isEmpty` true for no items; `onDone` calls `service.markDone`. `ReminderRow` renders title + "snoozed 2×" and an accessibility label containing the title and time.
- [ ] **Step 2:** FAIL → **Step 3:** `npx expo install @shopify/flash-list expo-haptics`; implement. **Step 4:** PASS.
- [ ] **Step 5:** Manual on device: swipe, haptics, countdown ticking, dark mode, Greek. Commit `feat(home): next-up card, day sections, swipe actions`.

### Task 11: Add / Edit sheet

**Files:**
- Create: `src/features/edit/use-edit-reminder-view-model.ts`, `src/features/edit/components/{TimeChips,AlertModePicker,RepeatPicker,SnoozePicker}.tsx`
- Modify: `src/app/reminder/new.tsx`, `src/app/reminder/[id]/edit.tsx`
- Test: `src/features/edit/__tests__/use-edit-reminder-view-model.test.ts`

**Interfaces:**
- Consumes: `ReminderService.create/update/get`, `quickTimes`, `getSettings/updateSettings`, `scheduler.isAlarmSupported()`.
- Produces: `useEditReminderViewModel(reminderId?: string): { title; setTitle; note; setNote; when: number | null; selectQuickTime(key); pickDateTime(ts); alertMode; alertModeOptions: AlertMode[]; setAlertMode; repeat: Recurrence | null; setRepeat; snoozeMinutes; setSnoozeMinutes; canSave: boolean; saveLabel: string /* "Add · 18:00 today" */; save(): Promise<boolean> }`.
- Rules: title autofocused; `alertModeOptions` = `['notification']` when alarm unsupported (segmented control hidden if single option), else all three; initial alert mode = `lastAlertMode ?? defaultAlertMode`; on save store `lastAlertMode`; first save that needs notifications calls `Notifications.requestPermissionsAsync()` (contextual permission) and, if denied, still saves and shows an inline hint linking to Settings; repeat options Never · Daily · Weekdays · Weekly(days) · Monthly · Custom (every N days); time for repeats is taken from `when`; snooze 5/10/15/30 default from settings; date picker via `@react-native-community/datetimepicker`.

- [ ] **Step 1: Write failing tests**: `canSave` false for whitespace title or no time; selecting `in1h` sets `when` = now+60min; alarm unsupported → options `['notification']`; save calls `service.create` with a `repeat` schedule whose `rule.time` equals `when`'s hour/minute when repeat = daily; edit mode pre-fills from existing reminder and calls `update`.
- [ ] **Step 2:** FAIL → **Step 3:** `npx expo install @react-native-community/datetimepicker`; implement. **Step 4:** PASS.
- [ ] **Step 5:** Manual: add in 3 taps, keyboard up on open, Greek labels fit. Commit `feat(edit): add/edit reminder sheet`.

### Task 12: Reminder detail

**Files:**
- Create: `src/features/detail/use-reminder-detail-view-model.ts`; Modify: `src/app/reminder/[id]/index.tsx`
- Test: `src/features/detail/__tests__/use-reminder-detail-view-model.test.ts`

**Interfaces:**
- Produces: `useReminderDetailViewModel(id): { reminder: Reminder | null; scheduleLabel: string; recent: Occurrence[] /* last 20 non-pending, newest first */; pending: Occurrence | null; onDone; onEdit; onStopRepeating; onDelete /* repeat → 'askSkipOrDelete' */ }`.
- UI: title, note, schedule + alert mode, pending occurrence with Done, recent history rows (outcome + snooze count), Stop repeating (repeats only), Delete (destructive confirm). Opening from a notification tap lands here.

- [ ] **Step 1:** Tests: `recent` excludes pending and is newest first; `onStopRepeating` calls service; unknown id → `reminder null` (screen shows not-found state and back button).
- [ ] **Steps 2–4:** FAIL → implement → PASS. **Step 5:** Commit `feat(detail): reminder detail with history and actions`.

### Task 13: History screen

**Files:**
- Create: `src/features/history/use-history-view-model.ts`; Modify: `src/app/history.tsx`
- Test: `src/features/history/__tests__/use-history-view-model.test.ts`

**Interfaces:**
- Produces: `useHistoryViewModel(): { filter: HistoryFilter; setFilter; query: string; setQuery; days: { dayStart: number; label: string; items: HomeItem[] }[] }` (uses `buildHistory`; label via `formatRelativeDay`).
- UI: segmented All · Done · Missed, search field in header, rows: title, time, outcome ("✓ Done at 18:12" / Missed / Skipped), "snoozed N×"; tap → `/reminder/[id]`; empty state per filter.

- [ ] **Steps 1–4:** Test filter + query wiring and day labels (Today/Yesterday); FAIL → implement → PASS. **Step 5:** Commit `feat(history): history screen with filters and search`.

### Task 14: Settings screen

**Files:**
- Create: `src/features/settings/use-settings-view-model.ts`; Modify: `src/app/settings.tsx`
- Test: `src/features/settings/__tests__/use-settings-view-model.test.ts`

**Interfaces:**
- Produces: `useSettingsViewModel(): { settings: Settings; setTheme; setLanguage; setDefaultAlertMode; setDefaultSnooze; alertModeOptions: AlertMode[]; notificationPermission: 'granted'|'denied'|'undetermined'; openSystemSettings(): void; privacyPolicyUrl: string; version: string }`.
- `PRIVACY_POLICY_URL` constant in `src/config.ts` (placeholder value until Plan 4 publishes the GitHub Pages URL).
- UI groups: Appearance (System/Light/Dark), Language (System/English/Ελληνικά, applies immediately and re-registers notification action titles), Reminders (default alert mode, default snooze), Notifications (permission status + "Open Settings" via `Linking.openSettings()`), About (privacy policy, version). Account section is **not** in this plan (Plan 3).

- [ ] **Steps 1–4:** Tests: `setLanguage('el')` persists and changes i18n language; `alertModeOptions` hides alarm when unsupported. FAIL → implement → PASS. **Step 5:** Commit `feat(settings): appearance, language, defaults, permissions`.

### Task 15: Sentry

**Files:**
- Modify: `src/services/telemetry.ts`, `src/app/_layout.tsx`, `app.json`, `metro.config.js` (create)
- Test: `src/services/__tests__/telemetry.test.ts`

**Interfaces:**
- Produces: `initTelemetry(): void`; `telemetry.captureException`; `scrubBreadcrumb(b: Breadcrumb): Breadcrumb | null` (drops `console` breadcrumbs and strips `message` from `ui.*`/`touch` breadcrumbs, so reminder titles never leave the device); root wrapped with `Sentry.wrap`; an error boundary screen with a "Try again" button.

- [ ] **Step 1: Create the Sentry project:** authenticate the Sentry MCP (`mcp__plugin_sentry_sentry__authenticate`) and create project **`reminder-app`** (platform React Native) in the owner's org; if MCP auth isn't possible, ask the owner to create it and paste the DSN. Record org slug + project in `app.json` `@sentry/react-native/expo` plugin; DSN via `EXPO_PUBLIC_SENTRY_DSN` in `.env` (git-ignored) and EAS env; `SENTRY_AUTH_TOKEN` only as an EAS secret, never committed.
- [ ] **Step 2:** Test: `scrubBreadcrumb({category:'console', message:'x'}) === null`; `scrubBreadcrumb({category:'ui.click', message:'Pick up package'}).message === undefined`; `initTelemetry` with no DSN does not call `Sentry.init`.
- [ ] **Step 3:** FAIL → `npx expo install @sentry/react-native`; implement per `https://docs.expo.dev/guides/using-sentry.md` (`getSentryExpoConfig` in metro config, `sendDefaultPii: false`, `environment` from build profile, `beforeBreadcrumb: scrubBreadcrumb`) → PASS.
- [ ] **Step 4:** On a dev build, trigger a test error from a temporary dev-only button, confirm it appears in Sentry with a readable stack, remove the button.
- [ ] **Step 5:** Commit `feat(telemetry): sentry with PII scrubbing`.

### Task 16: Verification pass

- [ ] **Step 1:** `npm test`, `npx expo lint`, `npx tsc --noEmit`, `npx expo-doctor` all clean (fix or document any doctor warning).
- [ ] **Step 2:** Device checklist on the iPhone (and an Android emulator): add one-time in 3 taps; notification fires locked & unlocked; Done and Snooze from the notification with app **killed** (Review Focus 1); change device time zone → daily reminder still at local time (Review Focus 2); 7-day absence simulated by changing date (Review Focus 4); edit time → only the new notification fires (Review Focus 5); EN ↔ EL switch with no truncated key labels; light/dark/high-contrast; VoiceOver reads rows and actions; cold start feels instant (no visible spinner).
- [ ] **Step 3:** Record results in the PR description; commit any fixes as separate commits.
