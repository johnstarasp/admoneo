# Plan 2: Real iPhone Alarms (AlarmKit) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reminders whose alert mode is **Alarm** or **Both** ring like a real alarm on iPhone (iOS 26+, AlarmKit), breaking through silent/Focus, with **Snooze** and **Stop**; "Both" leaves a notification after Stop until Done. Notifications keep working as today.

**Architecture:** A local Expo module `modules/alarm-kit` (Swift, AlarmKit) exposes a small `sync / authorization / pending actions` API. The JS `AlertScheduler` becomes a composite: notification alerts → existing notification scheduler; alarm/both alerts → the alarm module. Native Snooze/Stop buttons run App Intents in the app process, act immediately (re-schedule snooze / post the "Both" notification) and queue an action record that JS drains into `ReminderService` (exactly once) on launch/foreground.

**Tech Stack:** Expo SDK 58 local module (Expo Modules API, Swift), AlarmKit (iOS 26), App Intents (`LiveActivityIntent`), config plugin (`withInfoPlist`), existing ReminderService / alert-plan / notification responses / analytics.

**Spec:** `docs/superpowers/specs/2026-12-03-reminder-app-design.md` (§5 Constraints, §6.2 alarm engine, §7.1 Ringing, §7.2 Snooze/Stop/"Both", §8.3 Scheduling).

**Scope:** iPhone only. Android full-screen alarms are **Plan 2b** (same JS interface, Kotlin `setAlarmClock` + full-screen Activity). On Android this plan keeps `isAlarmSupported() === false`. Still deferred (backlog): background refresh to extend the 48-alert coverage window when the app isn't opened for days, cold-start notification-tap navigation check, queue-latency measurement on device.

## Global Constraints

- Follow AGENTS.md: read Expo v58 docs (https://docs.expo.dev/modules/get-started.md, module-api.md, config-plugin-and-native-module-tutorial.md, mocking.md) and Apple AlarmKit docs (https://developer.apple.com/documentation/alarmkit) before coding; scaffold with `npx create-expo-module@latest --local`; never edit `ios/`/`android/` (generated; git-ignored) — native config only via the module's config plugin and app.json.
- AlarmKit requires iOS 26.0+: every AlarmKit symbol behind `if #available(iOS 26.0, *)`; below iOS 26 `isSupported()` returns false and the app falls back to notifications (spec §5).
- Info.plist `NSAlarmKitUsageDescription` (EN) plus Greek localization; without it AlarmKit cannot schedule.
- Tint colour = systemOrange `#FF9500` (the only hex allowed outside `src/theme`, inside the Swift module, documented there). Button labels from localized strings (EN/EL) passed from JS — no hard-coded English in Swift.
- Exactly-once semantics for native actions (same discipline as notification responses). An alarm that rings after Done, or doesn't ring when due, is the worst failure.
- Analytics: native alarm actions log `reminder_snoozed {source:'alarm'}`; add `'alarm'` to the source enum and the jest analytics guard. Never user text.
- Plan cap stays ≤ 48 alerts total (existing `buildAlertPlan`).
- MVVM, theme tokens, i18n EN+EL, TypeScript strict, try/catch only at I/O boundaries; `npm test`, `npx expo lint`, `npx tsc --noEmit`, `npx expo-doctor` green.
- Smoke tests run on the **iPhone SE (2nd generation) iOS 26.4 simulator** (UDID `1D098B07-7602-49C6-A41E-9177E3CA2E5B`) with Maestro, release build.

## Review Focus

1. **Done in the app (or on the "Both" notification) while an alarm is scheduled** → the alarm is cancelled and never rings. Test in Task 3 (composite apply removes it) + native `sync` removal in Task 2.
2. **Snooze tapped on the alarm while the app is killed** → the alarm re-rings N minutes later (native) and the snooze is counted exactly once when JS next runs. Tests in Task 3 (drain is idempotent) + Task 5 device check.
3. **Alarm permission denied or iOS < 26** → reminders with Alarm/Both still alert as notifications; the UI never offers Alarm when unsupported. Tests in Tasks 3–4.
4. **Editing a reminder's time or mode** → the old alarm is replaced, not duplicated (deterministic alarm id per occurrence). Test in Task 2 (UUID determinism) + Task 3.
5. **"Both": Stop pressed** → a notification with Done/Snooze appears and stays until Done; Done clears it. Task 2 (native posts it) + Task 3 (existing dismiss rules cover it).

---

### Task 1: Spike + module scaffold, JS API, config plugin

**Files:** `modules/alarm-kit/` (scaffolded), `modules/alarm-kit/src/AlarmKit.types.ts`, `modules/alarm-kit/src/index.ts`, `modules/alarm-kit/mocks/AlarmKit.ts`, `modules/alarm-kit/app.plugin.js`, `modules/alarm-kit/plugin/src/index.ts`, `app.json` (plugin entry), `docs/superpowers/notes/alarmkit-spike.md`.

**Interfaces — Produces (JS, `@/modules/alarm-kit`):**
```ts
export type AlarmAuthorization = 'unsupported' | 'notDetermined' | 'authorized' | 'denied';
export type NativeAlarm = {
  occurrenceId: string;   // our id, e.g. "r1@1733990400000"
  reminderId: string;
  fireAt: number;         // epoch ms
  title: string;          // reminder title (shown on the alarm; stays on device)
  mode: 'alarm' | 'both';
  snoozeMinutes: number;
  labels: { stop: string; snooze: string; bothDone: string; bothSnooze: string };
};
export type AlarmAction = { key: string; occurrenceId: string; action: 'snooze' | 'stop'; at: number };
export function isSupported(): boolean;
export function getAuthorization(): AlarmAuthorization;
export function requestAuthorization(): Promise<AlarmAuthorization>;
export function sync(alarms: NativeAlarm[]): Promise<void>;          // make scheduled set == alarms (by occurrenceId)
export function scheduledOccurrenceIds(): Promise<string[]>;
export function drainActions(): Promise<AlarmAction[]>;              // returns and clears queued actions
export function addActionListener(cb: (a: AlarmAction) => void): { remove(): void };
```
- Config plugin: sets `NSAlarmKitUsageDescription` = "Lets your reminders ring like an alarm, even on silent." and adds an `el.lproj/InfoPlist.strings` value "Επιτρέπει στις υπενθυμίσεις σου να χτυπούν σαν ξυπνητήρι, ακόμη και στο αθόρυβο." (use the documented mod for localized Info.plist strings, or `withDangerousMod` if none — document which).

- [ ] **Step 1 (spike):** In a throwaway Xcode playground/app target on the iOS 26.4 simulator (outside the repo), confirm and record in `docs/superpowers/notes/alarmkit-spike.md`: the exact API to schedule a one-off alarm at an absolute `Date` (`Alarm.Schedule.fixed(Date)` if it exists; otherwise the closest documented form), `AlarmManager.AlarmConfiguration` factory that compiles, `AlarmPresentation.Alert` init with a custom secondary button (`secondaryButtonBehavior: .custom`) and `stopIntent`/`secondaryIntent` as `LiveActivityIntent`s, whether a widget extension is needed when no countdown presentation is used, and `AuthorizationState` cases. If `.fixed` does not exist, **stop and report** (the plan's one-off scheduling depends on it).
- [ ] **Step 2:** Scaffold `npx create-expo-module@latest --local` (name `alarm-kit`, native module name `AlarmKit`); set platforms to apple only (Android ships in Plan 2b; JS returns `isSupported() === false` there).
- [ ] **Step 3:** Write the typed JS wrapper + module mock (`mocks/AlarmKit.ts`) so jest-expo returns it from `requireNativeModule`; Android/web stub returns unsupported/no-op.
- [ ] **Step 4:** Write the config plugin; verify `npx expo prebuild --platform ios --clean --no-install` output contains the key and the Greek string (inspect generated files, then don't commit ios/).
- [ ] **Step 5:** `npm test`, lint, tsc, doctor. Commit `feat(alarms): alarm-kit module scaffold, JS API, config plugin`.

### Task 2: Swift implementation (AlarmKit + intents)

**Files:** `modules/alarm-kit/ios/AlarmKitModule.swift`, `modules/alarm-kit/ios/AlarmStore.swift`, `modules/alarm-kit/ios/AlarmIntents.swift`, `modules/alarm-kit/ios/AlarmId.swift`, podspec.

**Interfaces — Consumes:** Task 1 JS API (must match exactly). **Produces:** native behaviour below.

- `AlarmId.uuid(for occurrenceId: String) -> UUID` — deterministic name-based UUID (SHA-256 of `"reminderapp.alarm:" + occurrenceId`, first 16 bytes, RFC 4122 version 5/variant bits set). Same input → same UUID across launches.
- `AlarmStore` (UserDefaults suite `reminderapp.alarmkit`): `[UUID: NativeAlarm]` records for scheduled alarms; FIFO queue of `AlarmAction` (cap 200, drop oldest); `key = "<occurrenceId>:<action>:<at>"`.
- `sync(alarms)`: on the AlarmKit actor — for each stored/scheduled id not in `alarms` → `cancel(id:)` and drop record; for each alarm whose record differs (fireAt/title/mode/snooze/labels) or is missing → cancel existing id (ignore not-found) and `schedule(id:configuration:)` with: one-off schedule at `fireAt` (API from the spike), `AlarmAttributes(presentation: AlarmPresentation(alert: .init(title: title, stopButton: stop, secondaryButton: snooze, secondaryButtonBehavior: .custom)), metadata: ReminderAlarmMetadata(), tintColor: .orange-equivalent #FF9500)`, `stopIntent: StopAlarmIntent(occurrenceId)`, `secondaryIntent: SnoozeAlarmIntent(occurrenceId)`. Alarms with `fireAt <= now` are skipped (JS plan never sends past alerts).
- `SnoozeAlarmIntent: LiveActivityIntent` — `perform()`: stop the ringing alarm, schedule a new one-off alarm for the **same UUID** at `now + snoozeMinutes` (update the stored record's `fireAt`), enqueue `snooze` action, emit `onAction` event if JS is listening.
- `StopAlarmIntent: LiveActivityIntent` — `perform()`: stop the alarm, drop its record, enqueue `stop`; if `mode == 'both'`, post a local notification now via `UNUserNotificationCenter` with identifier = occurrenceId, `categoryIdentifier = "reminder"`, `userInfo` = `{ occurrenceId, fireAt }` (same payload shape as the JS scheduler so existing Done/Snooze handling and dismissal apply), title = alarm title, using `bothDone/bothSnooze` labels only via the existing JS-registered category.
- Authorization: map `AlarmManager.AuthorizationState` to `AlarmAuthorization`; `requestAuthorization()` calls the AlarmKit request.
- Everything behind `#available(iOS 26.0, *)`; errors from AlarmKit are thrown to JS as rejected promises with a code (no user text in messages).

- [ ] **Step 1:** Implement; build the iOS Release simulator app (`EXPO_PUBLIC_DIAGNOSTICS_SMOKE=1`, scheme `reminderApp`, destination the SE iOS 26.4 simulator) — **BUILD SUCCEEDED**.
- [ ] **Step 2:** Add a Swift unit test target only if the scaffold supports it cheaply; otherwise verify `AlarmId.uuid` determinism via a tiny `Function("debugUuid")` exposed only in `__DEV__` builds and a JS test against a fixed expected UUID string computed independently (document the vector in the test).
- [ ] **Step 3:** Commit `feat(alarms): AlarmKit scheduling, snooze/stop intents`.

### Task 3: Composite scheduler, permission, action drain (JS)

**Files:** `src/services/alarm-scheduler.ts` (+ test), `src/services/composite-scheduler.ts` (+ test), `src/services/alarm-permissions.ts` (+ test), `src/services/alarm-actions.ts` (+ test), `src/services/app-services.tsx`, `src/services/notification-task.ts` (headless path unaffected; verify), `src/services/analytics.ts` + `test/support/analytics-guard.ts` (add source `'alarm'`), i18n keys `alarm.stop`, `alarm.snooze`.

**Interfaces — Consumes:** Task 1 JS API; existing `AlertScheduler { isAlarmSupported(): boolean; presentedOccurrenceIds(): Promise<string[]>; apply(plan, dismissIds): Promise<void> }`, `PlannedAlert`, `ReminderService.snooze(occurrenceId)`, kv-store claim/release helpers in `notification-responses.ts`.
**Produces:**
- `createAlarmScheduler(): { apply(alarmAlerts: PlannedAlert[], snoozeMinutesById: Record<string, number>): Promise<void> }` → `AlarmKit.sync(...)` with localized labels from i18n.
- `createCompositeScheduler(notifications: AlertScheduler, alarms = createAlarmScheduler()): AlertScheduler` — `isAlarmSupported()` = `AlarmKit.isSupported() && getAuthorization() !== 'denied'`; `apply(plan, dismiss)`: alerts with mode `'notification'` → notifications; `'alarm' | 'both'` → alarms; **when alarms are not usable** (unsupported or denied) every alert goes to notifications (fallback, Review Focus 3); dismiss → notifications.
- `ensureAlarmPermission(): Promise<AlarmAuthorization>` (requests only when `'notDetermined'`).
- `drainAlarmActions(service): Promise<number>` — drains native queue; for each action claims `key` via the same kv de-dup as notification responses; `snooze` → `service.snooze(occurrenceId)` (service must treat an occurrence already snoozed by native as one snooze: it increments `snoozeCount` and sets `fireAt = max(fireAt, now) + N` — native already moved the alarm; the next `apply` re-syncs to the same time ± seconds, acceptable) and logs `reminder_snoozed {source:'alarm'}`; `stop` → no data change (occurrence stays pending/overdue per spec). Called on start, on AppState → active, and from the `onAction` listener.
- PlannedAlert needs `snoozeMinutes`: add `snoozeMinutes: SnoozeMinutes` to `PlannedAlert` in `src/domain/alert-plan.ts` (from the reminder) and update its tests.

- [ ] **Step 1:** Write failing tests: composite routes by mode; falls back to notifications when unsupported/denied; Done → next apply excludes the occurrence (alarm sync called without it — Review Focus 1); edit time → sync called with one alarm for that occurrence at the new time (Review Focus 4); drain applies each action once across two drains and across listener + drain (Review Focus 2); snooze action → `service.snooze` + analytics source `'alarm'`; stop → no service call; ensureAlarmPermission only requests when notDetermined.
- [ ] **Step 2:** Implement; wire into `app-services.tsx` (scheduler = composite; drain on mount/foreground/listener; unsubscribe on unmount).
- [ ] **Step 3:** `npm test`, lint, tsc. Commit `feat(alarms): composite scheduler, permission, native action drain`.

### Task 4: UI — offer Alarm/Both, permission prompts, settings status

**Files:** `src/features/edit/use-edit-reminder-view-model.ts` (+ test), `src/features/settings/use-settings-view-model.ts` + `SettingsScreen.tsx` (+ tests), `src/i18n/locales/{en,el}.json`.

**Interfaces — Consumes:** `scheduler.isAlarmSupported()`, `ensureAlarmPermission()`, `getAuthorization()` (via a small `alarm-permissions` wrapper — VMs never import the module directly).

- Edit sheet: Alarm/Notification/Both options appear when `AlarmKit.isSupported()` (even if `notDetermined`); saving a reminder with Alarm/Both calls `ensureAlarmPermission()` first; if the result is `denied`, still save, show the inline hint "Alarms are off — this reminder will notify instead" with a Settings button. Default mode from settings is coerced to `'notification'` when unsupported (already) **and** when denied.
- Settings: Notifications section gains an "Alarms" status row (`On` / `Off — Open Settings` / `Not available on this iPhone`) refreshed on foreground; default alert mode offers Alarm/Both when supported.
- EN/EL copy, natural Greek; analytics `alarm_permission {result}` (add to catalogue + guard).

- [ ] **Step 1:** Failing tests for: options shown when supported; save with Alarm requests permission once; denied → saved + hint, mode persisted as chosen but scheduling falls back (Task 3); Settings row states.
- [ ] **Step 2:** Implement. **Step 3:** tests/lint/tsc. Commit `feat(alarms): alarm option, permission flow, settings status`.

### Task 5: Smoke test on iPhone SE (iOS 26.4) + device checklist

- [ ] **Step 1:** `npx expo prebuild --platform ios --clean --no-install && (cd ios && pod install)`; Release simulator build with `EXPO_PUBLIC_DIAGNOSTICS_SMOKE=1` — BUILD SUCCEEDED.
- [ ] **Step 2:** Maestro flow (scratchpad, not committed) on the SE iOS 26.4 simulator: grant consent; add a reminder "Alarm smoke" with mode **Alarm** and a picked time 2 minutes ahead; accept the AlarmKit permission prompt; verify Home shows it with the alarm icon; wait for the alarm UI; tap **Snooze**; verify the app (relaunched) shows "snoozed 1×"; repeat with **Both** → Stop → a notification with Done appears; tap Done → reminder done, notification gone. Record screenshots. If the simulator's AlarmKit misbehaves (known reports: locked-screen alerts, permission prompt), record exactly what happened and move those checks to the device checklist.
- [ ] **Step 3:** Append a "Real iPhone checks" section to `docs/superpowers/notes/alarmkit-spike.md`: install via Xcode with a free Apple ID; alarm rings on silent and in Focus; locked screen; Snooze with app killed (counts once); Done in app cancels a pending alarm; Both → Stop → notification; edit time → only new time rings; iOS 26 alarm permission denied → notifications.
- [ ] **Step 4:** Commit `test(alarms): smoke notes and device checklist`.
