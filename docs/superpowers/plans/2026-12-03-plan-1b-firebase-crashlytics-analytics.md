# Plan 1b: Replace Sentry with Firebase Crashlytics + add Firebase Analytics

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Crash/error reporting via Firebase Crashlytics (Sentry removed) and privacy-safe usage analytics via Firebase Analytics, both gated by the user's consent.

**Architecture:** Keep the existing `telemetry` facade (`telemetry.captureException(e, context)`); swap its backend to Crashlytics. Add an `analytics` facade with a typed event API; screens/VMs call the facade only. React Native Firebase (`@react-native-firebase/app`, `/crashlytics`, `/analytics`) with Expo config plugins; development build required.

**Spec:** `docs/superpowers/specs/2026-12-03-reminder-app-design.md` (owner change 2026-12-03: Crashlytics instead of Sentry; add Analytics for screen use and actions).

## Decisions (owner-approved direction; details are the controller's calls)

- Firebase project: `reminder-app-is26`. iOS bundle id / Android package: `com.johnstarasp.reminderapp`. Config files committed at repo root: `GoogleService-Info.plist`, `google-services.json` (client config, not secrets).
- **Consent (EU/Greek users, GDPR):** analytics + crash collection are **off until the user agrees**. A one-time, dismissible card on Home asks "Help improve the app? Share anonymous usage and crash reports." (Yes / No thanks). Settings → Privacy has a toggle. Setting key `diagnosticsConsent: 'unknown' | 'granted' | 'denied'` (default `'unknown'` = off). `firebase.json` disables auto-collection by default; the app enables collection only when granted.
- **Never send user content:** no reminder titles/notes, no search queries, no reminder ids. Crashlytics: `recordError` with an `Error` whose message is replaced by `'[redacted]'` (keep `name` and stack); custom keys only the static `op` tag; no `log()` of user strings.
- **Events** (snake_case, ≤ 40 chars, params are enums/numbers only):
  - `screen_view` — on route change, `screen_name` = route template (`home`, `history`, `settings`, `reminder_new`, `reminder_detail`, `reminder_edit`), never ids.
  - `reminder_created` {alert_mode, repeat_kind ('none'|'daily'|'weekdays'|'weekly'|'monthly'|'every_n_days'), time_source ('in30'|'in1h'|'tonight'|'tomorrow_evening'|'tomorrow_morning'|'custom'), has_note (0/1)}
  - `reminder_updated` {schedule_changed (0/1)}
  - `reminder_done` / `reminder_snoozed` {source: 'hero'|'swipe'|'row'|'detail'|'notification'}
  - `occurrence_skipped`, `reminder_deleted` {repeat (0/1)}, `repeat_stopped`
  - `history_filter` {filter}
  - `history_search` — fired once per completed search (query non-empty and unchanged for 1 s, or submitted), params {query_length_bucket: '1-3'|'4-10'|'11+', result_count_bucket: '0'|'1-5'|'6+'}; never the text. (Owner: wants to know how many searches are done.)
  - Notes (owner: wants to count notes created): `reminder_created.has_note` plus `note_added` when a note goes from empty → non-empty on create or edit, `note_removed` when it goes non-empty → empty; `reminder_updated` {schedule_changed, note_changed (0/1), title_changed (0/1)}.
  - `sheet_cancelled` {sheet: 'new'|'edit'} (abandoned adds), `quick_time_chip` {chip} (which chips are used), `date_picker_opened`.
  - Time spent per screen (owner: "where most time is spent"): comes from GA4's engagement time attributed to the current `screen_view`; to make it reliable, log `screen_view` on every focus (including returning to a screen and app foreground), not only on first mount — still once per focus.
  - `setting_changed` {setting: 'theme'|'language'|'default_alert_mode'|'default_snooze'|'diagnostics', value}
  - `notification_permission` {result: 'granted'|'denied'}
- Remove `@sentry/react-native`, its plugin, `metro.config.js` Sentry wrapper (use `expo/metro-config` default or delete the file), `.env.example` DSN line, Sentry jest mock.

## Global Constraints (from Plan 1, unchanged)
AGENTS.md (read Expo v58 docs: https://docs.expo.dev/guides/using-firebase.md, RN Firebase Expo docs; `npx expo install`; native config only via app.json/config plugins; never edit ios/ android/); MVVM (VMs/screens call facades, never Firebase directly); no hex/rgb/font names outside src/theme; all copy via i18n EN+EL; TypeScript strict, no `any`; try/catch only at I/O boundaries; tests green: `npm test`, `npx expo lint`, `npx tsc --noEmit`, `npx expo-doctor`, `npx expo export --platform ios`.

## Review Focus
1. No user content in any Crashlytics or Analytics call (titles, notes, queries, ids). Test with a spy on the facades.
2. Collection stays disabled until consent is granted, including on cold start and in the Android headless task.
3. Switching consent off at runtime disables both Crashlytics and Analytics collection immediately.
4. Jest still runs without native Firebase modules (mocks), and the app bundle still exports.
5. Screen tracking never fires twice for one navigation and never includes route params.

---

### Task 1: Crashlytics backend, Sentry removal, consent setting

**Files:** `package.json`, `app.json`, `firebase.json` (create), `metro.config.js`, `.env.example`, `jest.setup.ts`, `src/services/telemetry.ts` (+ test), `src/data/settings.ts` (+ test), `src/services/diagnostics.ts` (create, + test).

**Interfaces — Produces:**
- `Settings.diagnosticsConsent: 'unknown' | 'granted' | 'denied'` (default `'unknown'`; corrupt → default).
- `applyDiagnosticsConsent(consent): Promise<void>` in `src/services/diagnostics.ts` — sets Crashlytics + Analytics collection enabled iff `'granted'`; called at startup (root layout, after settings read) and on change.
- `telemetry.captureException(e: unknown, context?: Record<string, string>): void` (unchanged signature) → Crashlytics `recordError(redacted)` + `setAttribute('op', …)` when consent granted; no-op otherwise.
- `redactError(e: unknown): Error` — same `name`, message `'[redacted]'`, original stack.

- [ ] Write failing tests: redactError keeps name/stack and drops message; captureException no-op when consent ≠ granted; calls recordError with redacted error when granted; context values other than `op` are dropped; settings default/corrupt handling for `diagnosticsConsent`; applyDiagnosticsConsent toggles both SDKs' collection.
- [ ] Remove Sentry (package, plugin, metro wrapper, mocks, DSN env); `npx expo install @react-native-firebase/app @react-native-firebase/crashlytics @react-native-firebase/analytics expo-build-properties`; configure per the Expo Firebase guide for SDK 58 (plugins, `ios.googleServicesFile`, `android.googleServicesFile`, `ios.bundleIdentifier`, `android.package`, build properties as required, `firebase.json` with auto-collection disabled).
- [ ] Implement; global jest mocks for the three RNFirebase modules.
- [ ] Verify: `npm test`, lint, tsc, `npx expo-doctor`, iOS export. Commit `feat(telemetry): firebase crashlytics with consent; remove sentry`.

### Task 2: Analytics facade, screen tracking, events, consent UI

**Files:** `src/services/analytics.ts` (+ test), `src/app/_layout.tsx` (screen tracking), feature VMs/screens (home, edit, detail, history, settings), notification responses (done/snooze source `'notification'`), `src/features/home/components/DiagnosticsConsentCard.tsx`, settings screen Privacy section, `src/i18n/locales/{en,el}.json`.

**Interfaces — Consumes:** Task 1 consent setting + `applyDiagnosticsConsent`. **Produces:** `analytics.screen(name: ScreenName)`, `analytics.event<E extends EventName>(name: E, params: EventParams[E])` (typed map per the Decisions list); no-op when consent ≠ granted.

- [ ] Write failing tests: typed facade forwards to `logEvent`/`logScreenView` only when granted; route → screen_name mapping (incl. `/reminder/abc` → `reminder_detail`, no id); screen tracking fires once per pathname change; each listed VM action emits its event with the right `source`/params and **no string param outside the enum sets** (assert on a spy); consent card shows only when `'unknown'`, Yes → granted (+ collection enabled), No → denied, never shows again; Settings toggle flips consent.
- [ ] Implement; EN+EL copy (natural Greek).
- [ ] Verify all checks + export. Commit `feat(analytics): consent-gated firebase analytics with screen and action events`.

### Owner steps (not code)
- Enable **Google Analytics** for project `reminder-app-is26` in the Firebase console (Project settings → Integrations → Google Analytics → Enable). Then re-download the two config files (`firebase apps:sdkconfig …`) so `IS_ANALYTICS_ENABLED` is true.
- Run on a development build (`npx expo run:ios`); RN Firebase does not run in Expo Go.
