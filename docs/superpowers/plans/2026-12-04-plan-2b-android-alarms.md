# Plan 2b: Real Android Alarms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On Android, reminders with alert mode **Alarm** or **Both** ring like a real alarm — exact time, sound on the alarm stream, full-screen over the lock screen — with **Done · Snooze · Stop**; "Both" leaves a Done/Snooze notification after Stop. Same JS interface as iOS (Plan 2), so the composite scheduler, drain and UI work unchanged where possible.

**Architecture:** Add an Android implementation (Kotlin) to the existing local module `modules/alarm-kit`, behind the same JS API (`isSupported`, `getAuthorization`, `requestAuthorization`, `sync`, `stop`, `scheduledOccurrenceIds`, `drainActions`, `addActionListener`). Alarms are scheduled with `AlarmManager.setAlarmClock`; when one fires, a receiver posts a high-priority notification on an **alarm channel** (alarm audio usage, insistent) with a **full-screen intent** to a native `AlarmActivity` (shown over the lock screen). Done/Snooze/Stop run in a receiver even when the app is killed, act immediately (silence / re-schedule snooze / post the "Both" notification) and queue an action for JS to drain — exactly the iOS contract, plus a new `done` action. A boot/time-change receiver re-registers alarms from the module's own store.

**Tech Stack:** Expo SDK 58 local module (Expo Modules API, Kotlin), `AlarmManager.setAlarmClock`, `NotificationCompat` full-screen intent, `Activity` with `setShowWhenLocked`/`setTurnScreenOn`, `BroadcastReceiver`s, `SharedPreferences` store, config plugin (`withAndroidManifest`), existing JS composite scheduler/drain/analytics.

**Spec:** `docs/superpowers/specs/2026-12-03-reminder-app-design.md` (§5 Android constraints, §7.1 Ringing — Android full-screen with Done/Snooze/Stop, big time, title, note, snooze count; §7.2; §8.3 reboot/time-change).

## Global Constraints

- Follow AGENTS.md: read Expo v58 module docs (https://docs.expo.dev/modules/module-api.md, config-plugin-and-native-module-tutorial.md) and Android docs before coding: exact alarms (https://developer.android.com/develop/background-work/services/alarms/schedule), full-screen intents (https://developer.android.com/develop/ui/views/notifications/time-sensitive and `NotificationManager.canUseFullScreenIntent()`), alarm channel audio. Never edit `android/` (generated) — manifest via the module's config plugin.
- **Permissions** (declared by the plugin): `USE_EXACT_ALARM` (API 33+, alarm-clock apps; Play Console declaration required — note in the device/store checklist), `SCHEDULE_EXACT_ALARM` with `android:maxSdkVersion="32"`, `USE_FULL_SCREEN_INTENT`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`, `VIBRATE`. No foreground service.
- **Authorization mapping** (`getAuthorization`): `unsupported` below API 26; `notDetermined` while POST_NOTIFICATIONS has never been asked; `authorized` when notifications enabled AND exact alarms allowed AND (API < 34 OR `canUseFullScreenIntent()`); else `denied`. `requestAuthorization` asks POST_NOTIFICATIONS (via the existing expo-notifications permission flow is acceptable — reuse it from JS) and, if exact alarms or full-screen are off, returns `denied` (Settings deep links handled in Task 4).
- **Same JS contract** as iOS: `NativeAlarm`, `AlarmAction` (add action `'done'`, Android only), deterministic per-occurrence ids, action key `<occurrenceId>:<action>:<at>`, queue cap 200, `stop()` silences without queueing, sync skips past alarms except the iOS near-due rule (≤ 60 s late and no live/pending action → schedule at now+1 s).
- `NativeAlarm` gains optional `note?: string | null`, `snoozeCount?: number`, `colors?: { background: string; onBackground: string; tint: string; onTint: string }` (passed from JS theme tokens; iOS ignores them).
- Alarm sound: default system alarm sound on the alarm stream (`AudioAttributes.USAGE_ALARM`), insistent until Done/Snooze/Stop or 5 minutes (auto-stop → behaves like Stop). Vibration pattern on.
- UI strings come from JS labels (EN/EL); no hard-coded English in Kotlin except notification channel name fallback (channel name/description passed from JS at sync time).
- Never user text in telemetry/analytics. TypeScript strict; Kotlin warnings-free; `npm test`, lint, tsc, expo-doctor, `./gradlew assembleRelease` green.
- Smoke tests on the Android emulator (AVD `Medium_Phone_API_37.0`) with Maestro + adb, release build.

## Review Focus

1. **Alarm fires with the app killed and the phone locked/idle** → full-screen alarm shows and sounds; Done/Snooze/Stop work without opening the app; JS applies the action exactly once on next launch. Tests: Kotlin receiver logic via JS-facing contract + Task 5 emulator run (`adb shell am kill`, `adb shell input keyevent 26`).
2. **Reboot / time-zone / clock change** → alarms re-registered at the correct wall-clock time. Task 2 (boot receiver) + Task 5 (`adb reboot` or `am broadcast -a android.intent.action.BOOT_COMPLETED` on emulator; `adb shell cmd time_zone_detector`/settings tz change).
3. **Exact-alarm or full-screen permission revoked** → Alarm reminders fall back to notifications (composite already falls back when `getAuthorization() !== 'authorized'`); Settings shows "Off — Open Settings" deep-linking to the right screen. Tasks 1, 4.
4. **Done in app / edit / delete while ringing** → alarm silenced and notification removed (existing `stop()` path). Task 2 + Task 5.
5. **Double delivery** (receiver fires twice, user double-taps Done) → applied once (deterministic ids + key de-dup already in JS). Task 3 test.

---

### Task 1: Android module scaffold, permissions, store, authorization

**Files:** `modules/alarm-kit/expo-module.config.json` (add android), `modules/alarm-kit/android/build.gradle`, `modules/alarm-kit/android/src/main/java/expo/modules/alarmkit/{ExpoAlarmKitModule.kt,AlarmStore.kt,AlarmIds.kt,AlarmAuthorization.kt}`, `modules/alarm-kit/plugin/src/index.ts` (+ test), `modules/alarm-kit/src/index.ts` + types + mock (Android no longer hard-unsupported: use the native module when present).

**Interfaces — Produces:** Kotlin module named `AlarmKit` with the full JS API (sync/stop/drain may be stubs this task); `AlarmIds.requestCode(occurrenceId): Int` (stable: first 4 bytes of SHA-256 of `"reminderapp.alarm:"+id`, masked positive); `AlarmStore` (SharedPreferences `reminderapp.alarmkit`: records JSON by occurrenceId, action FIFO cap 200, thread-safe); `getAuthorization()` per Global Constraints; manifest entries via plugin (permissions above; receivers `AlarmReceiver`, `AlarmActionReceiver`, `BootReceiver` (BOOT_COMPLETED, LOCKED_BOOT_COMPLETED, TIME_SET, TIMEZONE_CHANGED, MY_PACKAGE_REPLACED); activity `AlarmActivity` with `showWhenLocked`, `turnScreenOn`, `excludeFromRecents`, `launchMode=singleInstance`, theme without action bar).

- [ ] Failing tests: plugin adds every permission (SCHEDULE_EXACT_ALARM with maxSdkVersion 32), receivers with intent filters, activity attributes; JS wrapper uses the native module on Android when present and stays unsupported when absent; `NativeAlarm` optional fields typed.
- [ ] Implement; `npx expo prebuild --platform android --clean --no-install` then inspect the merged manifest; `cd android && ./gradlew assembleDebug` → BUILD SUCCESSFUL. Delete android/ before committing.
- [ ] Commit `feat(alarms-android): module scaffold, manifest, store, authorization`.

### Task 2: Scheduling, firing, actions, boot (Kotlin)

**Files:** `.../AlarmScheduler.kt`, `AlarmReceiver.kt`, `AlarmActionReceiver.kt`, `BootReceiver.kt`, `AlarmNotifications.kt`, module functions.

**Interfaces — Consumes:** Task 1. **Produces:**
- `sync(alarms)`: diff vs store (by occurrenceId and payload): cancel removed (`AlarmManager.cancel` + cancel notification), (re)schedule changed/new with `setAlarmClock(AlarmClockInfo(fireAt, showIntent=open app), firePendingIntent)` (`FLAG_IMMUTABLE|FLAG_UPDATE_CURRENT`, request code from `AlarmIds`); skip past alarms except near-due rule; keep records with undrained snooze/stop/done actions untouched (mirror iOS guards).
- `AlarmReceiver.onReceive`: load record; post notification on channel `alarms` (importance HIGH, alarm sound with `USAGE_ALARM`, vibration, `setCategory(CATEGORY_ALARM)`, `setFullScreenIntent(AlarmActivity, true)`, `FLAG_INSISTENT`, ongoing, actions Done/Snooze/Stop → `AlarmActionReceiver`), id = request code; schedule a 5-minute auto-stop.
- `AlarmActionReceiver`: `done` → cancel notification, drop record, queue `done`; `snooze` → cancel notification, reschedule same request code at `floor(now)+snoozeMinutes`, update record fireAt, queue `snooze`; `stop` → cancel notification, drop record, queue `stop`, if mode `both` post a normal notification on the existing JS channel id `reminders` with identifier/data matching expo-notifications' scheduled ones (`occurrenceId`, `reminderId`, `fireAt`; category `reminder`) — **read how expo-notifications builds Android notifications and their response payloads so the existing JS Done/Snooze handling works for it**, or, if matching is impractical, post it with the same Done/Snooze actions handled natively (queue `done`/`snooze`) and document. Emit `onAction` events when JS is listening.
- `stop(ids)`: cancel alarms + notifications + finish `AlarmActivity` if showing that occurrence (local broadcast), drop records, no queue.
- `BootReceiver`: re-register every stored future record (and near-due within 60 s); records more than 60 s late are dropped as missed.
- `scheduledOccurrenceIds()`, `drainActions()` as on iOS.

- [ ] Failing tests where possible on the JS side (contract/mocks); Kotlin logic kept small and pure-ish (`AlarmPlanner.decide(records, desired, now, pendingActionIds)` pure function with JVM unit tests under `modules/alarm-kit/android/src/test` if the module build supports it — otherwise document why and rely on Task 5).
- [ ] `./gradlew assembleRelease` BUILD SUCCESSFUL; quick emulator check: alarm 60 s ahead fires a full-screen notification with sound.
- [ ] Commit `feat(alarms-android): exact alarms, full-screen notification, actions, boot`.

### Task 3: Full-screen AlarmActivity

**Files:** `.../AlarmActivity.kt` (+ layout or Compose), resources (drawables only via plugin-free module `res/`), strings passed via intent extras.

- Over lock screen, screen on, keeps ringing (sound comes from the notification; the activity shows UI and handles buttons via the same `AlarmActionReceiver` logic). Layout per spec §7.1: big current time (24/12 h per system), label "Reminder", title, note (if any), "snoozed N×" (if > 0), buttons **Done** (tint fill, onTint text), **Snooze N min**, **Stop** (text button). Colours from `NativeAlarm.colors` (light/dark from system). Large touch targets (≥ 56 dp), TalkBack labels, respects font scale.
- Back button = Stop. Finishes itself on any action or when `stop(ids)` is called for its occurrence.

- [ ] Build + emulator screenshot of the activity over the lock screen (`adb shell input keyevent 26` before fire) in light and dark.
- [ ] Commit `feat(alarms-android): full-screen alarm screen`.

### Task 4: JS integration and UI

**Files:** `src/services/alarm-scheduler.ts` (pass note, snoozeCount, colors, channel strings), `src/services/alarm-actions.ts` (`done` → `service.markDone(occurrenceId)` with the action key de-dup; analytics `reminder_done {source:'alarm'}`; add `'alarm'` to that source enum if missing), `src/services/alarm-permissions.ts` + Settings Alarms row (Android states: On / Off — Open Settings deep-linking to `ACTION_REQUEST_SCHEDULE_EXACT_ALARM` or `ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT` — add a native `openAlarmSettings()` to the module), Edit sheet offers Alarm/Both on Android when supported, i18n EN/EL.

- [ ] Failing tests: drained `done` marks the occurrence done exactly once; composite falls back to notifications on Android when not authorized; Settings row shows the Android states; NativeAlarm carries note/snoozeCount/colors from the reminder + theme.
- [ ] Implement; tests, lint, tsc. Commit `feat(alarms-android): JS integration, done action, settings`.

### Task 5: Android emulator smoke test + checklist

- [ ] Release build (`EXPO_PUBLIC_DIAGNOSTICS_SMOKE=1`), install on AVD `Medium_Phone_API_37.0`.
- [ ] Maestro/adb scenarios (screenshots to the scratchpad): Alarm reminder 1 min ahead with the screen off → full-screen alarm shows over lock screen; **Done** → reminder done; **Snooze** → re-rings after N min, app shows "snoozed 1×"; **Both → Stop** → notification with Done/Snooze → Done clears; app killed (`am force-stop` is too strong — use `am kill` after backgrounding) before firing still rings; `adb shell am broadcast -a android.intent.action.BOOT_COMPLETED -p com.johnstarasp.reminderapp` re-registers (check `adb shell dumpsys alarm | grep reminderapp`); revoke exact alarm (`adb shell appops set com.johnstarasp.reminderapp SCHEDULE_EXACT_ALARM deny` on API ≥ 33 use USE_EXACT_ALARM note) → falls back to notification.
- [ ] Append "Android" sections (results + real-device checklist incl. Play Console `USE_EXACT_ALARM` / full-screen intent declarations, Doze, OEM battery savers) to `docs/superpowers/notes/alarmkit-spike.md`. Commit `test(alarms-android): emulator smoke notes and checklist`.
