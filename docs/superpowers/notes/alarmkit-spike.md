# AlarmKit spike (Plan 2, Task 1 Step 1)

Verified against the iOS SDK's `AlarmKit.swiftinterface` (Xcode 27.2, iPhoneSimulator27.2.sdk).
Every symbol below is `@available(iOS 26.0, *)` and `@available(macCatalyst, unavailable)`.

## APIs we rely on

- `Alarm.Schedule.fixed(Foundation.Date)` — one-shot alarm at an absolute date (our occurrences are absolute).
- `AlarmManager.shared` — singleton.
- `AlarmManager.AlarmConfiguration<Metadata>.alarm(schedule:attributes:stopIntent:secondaryIntent:sound:)`
  — `schedule: Alarm.Schedule?`, `attributes: AlarmAttributes<Metadata>`,
  `stopIntent` / `secondaryIntent: (any LiveActivityIntent)?`, `sound: AlertConfiguration.AlertSound = .default`.
- `AlarmPresentation.Alert(title:stopButton:secondaryButton:secondaryButtonBehavior:)`;
  `AlarmPresentation.Alert.SecondaryButtonBehavior` cases `.countdown` (built-in snooze/repeat) and `.custom` (runs `secondaryIntent`).
- `AlarmManager.schedule(id: Alarm.ID, configuration:) async throws -> Alarm` (`Alarm.ID` is a `UUID`).
- `AlarmManager.cancel(id:) throws`, `stop(id:) throws`, `var alarms: [Alarm] { get throws }`,
  `alarmUpdates: some AsyncSequence<[Alarm], Never>`.
- `AlarmManager.AuthorizationState`: `notDetermined` / `denied` / `authorized`;
  `var authorizationState` (sync) and `requestAuthorization() async throws -> AuthorizationState`;
  `authorizationUpdates: some AsyncSequence<AuthorizationState, Never>`.
- `AlarmManager.AlarmError.maximumLimitReached`.

## Project decisions

- `Info.plist` needs `NSAlarmKitUsageDescription`, or AlarmKit cannot schedule. Set by
  `modules/alarm-kit` config plugin (EN in Info.plist, EL via `locales.el.ios` → `el.lproj/InfoPlist.strings`).
- AlarmKit is weak-linked (`s.weak_frameworks = 'AlarmKit'` in the podspec) because the app deploys below iOS 26;
  all symbols are behind `if #available(iOS 26.0, *)`.
- The Swift module/pod is named `ExpoAlarmKit` (create-expo-module renames `AlarmKit` because it collides with
  Apple's framework); the JS-facing native module name stays `AlarmKit` (`Name("AlarmKit")`).
- Open for Task 2: confirm on a real build that no widget extension / Live Activity UI is required when the
  alarm uses only an `Alert` presentation (no countdown presentation).

## Simulator results (Plan 2, Task 5)

Release simulator build (`EXPO_PUBLIC_DIAGNOSTICS_SMOKE=1`, clean prebuild + pod install), iPhone SE (2nd gen),
iOS 26.4 simulator, driven with Maestro (flows kept outside the repo). Times were set with the inline date/time picker
a few minutes ahead.

- **Permission (simulator limit, expected):** saving an Alarm reminder showed no AlarmKit prompt; authorization came
  back denied at once, and the sheet showed "Saved. Alarms are off — this reminder will notify instead." with
  Open Settings. Enabled via Settings › Apps › reminderApp › Alarms. On returning to the app, Settings showed
  "Alarms: On" and the pending reminder was re-synced to an AlarmKit alarm (no app restart needed).
- **Alarm → Snooze: PASS.** Home showed the reminder with the alarm icon ("Next up · Alarm"). The alarm UI rang on
  time (title, orange tint, Snooze zzz, X). Snooze moved it by the reminder's snooze (10 min) on the same alarm UUID,
  Home showed "snoozed 1×" immediately, and after a cold relaunch still "snoozed 1×" (counted once).
- **Done in app cancels pending alarms: PASS.** Done on the snoozed reminder and Done on a freshly scheduled Alarm
  reminder both removed the AlarmKit alarm at once (`mobiletimerd: Removing alarm`); neither rang at its time.
- **Both → Stop → notification → Done: PASS.** Only the alarm UI rang (no simultaneous notification). Stop posted
  the "Both" notification; it carries the **Done** and **Snooze** actions (seen via Notification Center › View).
  Done removed the notification and marked the reminder done (app shows it struck through, "· done").
- Not checkable on the simulator: the real permission prompt, silent switch / Focus, locked-screen full-screen alarm,
  sound. These are in the device checklist below.

## Real iPhone checks

Run on a physical iPhone with iOS 26+ (AlarmKit is unavailable below 26; those devices must fall back to notifications).

1. **Install:** open `ios/reminderApp.xcworkspace` in Xcode after `npx expo prebuild --platform ios --clean` and
   `pod install`; sign with a free Apple ID (Personal Team), pick the device, Run (Release scheme for realistic
   behavior). Trust the developer profile in Settings › General › VPN & Device Management.
2. **Permission prompt:** first save of an Alarm reminder shows the system AlarmKit prompt with our usage text
   (EN and EL). Allow → Settings shows "Alarms: On".
3. **Rings on silent and in Focus:** ring switch on silent, and a Focus (e.g. Do Not Disturb) active → the alarm
   still sounds and shows full screen / Dynamic Island.
4. **Locked screen:** lock the phone before the time → full-screen alarm UI with title, Snooze and Stop.
5. **Snooze with the app killed:** swipe the app away, let the alarm ring, tap Snooze → rings again after the
   snooze minutes; open the app → "snoozed 1×" (counted once, not twice after a second launch).
6. **Done in app cancels a pending alarm:** schedule an alarm a few minutes ahead, tap Done in the app → it never
   rings (wait past the time).
7. **Both → Stop → notification:** a Both reminder rings as an alarm only; Stop → a notification appears with Done
   and Snooze; Done marks the reminder done and removes the notification.
8. **Edit time → only the new time rings:** edit a scheduled alarm reminder to a later time → nothing at the old
   time, rings once at the new time.
9. **Permission denied → notifications:** Settings › Apps › reminderApp › Alarms off (or deny the prompt) → saving an
   Alarm/Both reminder shows the "Alarms are off" hint, Settings shows "Off — Open Settings", and the reminder still
   alerts as a notification at its time.
10. **Tapping the alarm opens the reminder:** let an Alarm reminder ring; tap the alarm UI / Live Activity (not a
    button) → the app opens on that reminder with the highlighted "From your alarm" Done; Done silences it. Also:
    Stop, then open the app within 2 minutes → same screen; after 2 minutes → Home.

## Tapping the alarm opens the reminder (spec §7.1)

**What AlarmKit offers (Xcode 27.2 SDK `AlarmKit.swiftinterface`):** tapping the alarm UI / Live Activity
just opens the app; no launch parameter says which alarm. `AlarmConfiguration.alarm(schedule:attributes:
appEntityIdentifier:stopIntent:secondaryIntent:sound:)` takes an `AppIntents.EntityIdentifier`, but that
overload is `@available(iOS 27.0, *)` only (and needs an `AppEntity` plus an open intent to route it), so it
cannot serve iOS 26. `SecondaryButtonBehavior` is only `.countdown` / `.custom` (runs `secondaryIntent`,
which is our Snooze) — no "open app" behaviour. Revisit `appEntityIdentifier` when the minimum is iOS 27.

**Mechanism used (inference on open):** on a cold start and on every resume from the background (not on
inactive→active blips such as Control Center, Face ID or a system alert), after the native action drain,
`src/services/alarm-open.ts › openFromAlarm` decides (pure `decideAlarmOpen`):
1. `AlarmKit.currentAlerting()` (native: `AlarmManager.shared.alarms` filtered to `.alerting`, joined with the
   `AlarmStore` record; latest `fireAt` wins) → that reminder; key `ring:<occurrenceId>:<fireAt>`.
2. else the newest drained `stop` action with `at` within 120 s → that reminder; key `stop:<action key>`,
   skipped if that occurrence's ring was ever opened, or anything about it within 120 s before the stop.
If the occurrence is still pending it opens `/reminder/<id>?focus=done&occurrence=<occurrenceId>` without
stacking a duplicate or discarding edits: on any add/edit form → no navigation (the alarm UI still handles the
alarm); already on that reminder → params updated in place; otherwise push. Keys are persisted (kv-store) so each ring
navigates once; the decision is claimed synchronously after the only `await`, so overlapping calls cannot both
navigate. Never on Android; skipped while `AppState` is `background` (an intent can launch the app there).
A notification tap (noted as soon as the response arrives, before it is applied) within 10 s wins, and a notification tap for a
reminder the alarm path opened within 10 s is not pushed a second time.

The detail screen shows the highlighted card (brand-tint border, muted "From your alarm" label, alarm-coloured
icon only) right under the title only while that occurrence is the pending one, with a full-width Done, scrolls it into view and sends
screen-reader focus to Done. Done → `markDone` → reschedule → the composite scheduler stops the ringing alarm.

**Simulator (iPhone SE, iOS 26.4, Release):** an Alarm reminder rang; opening the app while it rang landed on
the reminder with the highlighted "From your alarm" Done card (native `currentAlerting` saw the alarm as
`.alerting`); Done stopped and removed the AlarmKit alarm and marked the occurrence done. Tapping the alarm
banner itself on the simulator did not open the app: it dismissed the banner and AlarmKit dropped the alarm
without running the Stop intent (no action queued), so neither signal fires afterwards. Check on a real device
whether tapping the full-screen alarm / Live Activity opens the app while still `.alerting` (device checklist).

## Android emulator results (Plan 2b, Task 5)

Release APK (`EXPO_PUBLIC_DIAGNOSTICS_SMOKE=1`, `expo prebuild --clean` + `assembleRelease`) installed over the
existing app (`adb install -r`, data kept) on AVD `Medium_Phone_API_37.0` (API 37). Reminders were created in the real
UI ("In 30 min"); the clock was moved with `adb shell cmd alarm set-time <ms>` (auto_time off). Before each firing
the app was backgrounded and `am kill`ed and the screen turned off. Verified with `dumpsys alarm` (RTC_WAKEUP
`expo.modules.alarmkit.action.FIRE`, `exactAllowReason=policy_permission`), `dumpsys notification`, `dumpsys audio`.

| Scenario | Result |
|----------|--------|
| Alarm, app killed, screen off → full-screen alarm screen | PASS: AlarmActivity on top, channel `alarms`, ONGOING\|INSISTENT, category alarm, 3 actions, audio `USAGE_ALARM` |
| Over a real lock screen (swipe keyguard, `isKeyguardShowing=true`) | PASS |
| Done on the alarm screen | PASS: sound + notification gone; app shows the reminder done |
| Snooze | PASS: FIRE re-registered at tap + 10 min, re-rang showing "snoozed 1×"; app shows "snoozed 1×" (counted once) |
| Both → Stop → follow-up notification | PASS: posted on `reminders` with Done / Snooze |
| Follow-up **Done with the app killed** | **FAIL — known Plan 1 bug** (`notification-task.ts`): the headless task runs ("Finished task 'reminder-notification-actions'") but nothing changes; notification stays, reminder stays overdue. Same as Task 2's NotifT2 baseline; separate follow-up |
| Native Done on a **repeating** (daily) alarm, app killed | PASS: occurrence done; the next day's FIRE stays registered before and after the app opens (lookahead topped up to 8); it rang the next day |
| `adb reboot` | PASS: all 7 FIRE alarms re-registered by BootReceiver without opening the app (swipe keyguard, so the user unlocked at boot); one then rang |
| Time-zone change Athens → London (`service call alarm 3 s16 Europe/London`) | PASS: native alarms keep their absolute times until the app runs; on opening, JS re-plans to the floating local time (03:41 London) and it rang at 03:41 GMT; other reminders show shifted local times. Side effect (Plan 1 floating-time reconcile, not alarm-specific): moving west created a "Missed" occurrence for the previous day at the new local 03:41 that never existed |
| Revoke exact alarms | Not possible on the emulator: `appops set … SCHEDULE_EXACT_ALARM deny` has no effect (op stays `default`) because `USE_EXACT_ALARM` is held; `pm revoke` refuses it; there is no `USE_EXACT_ALARM` appop. The deep link is covered by unit tests only |
| Revoke full-screen intent (`appops set … USE_FULL_SCREEN_INTENT deny`) | PASS: Settings → Alarms "Off — Open Settings"; all alarms fall back to notifications (8 `NOTIFICATION_EVENT`, 0 FIRE); the row opens "Full-screen notifications" for the app; allowing it → On and 8 FIRE again |
| Block the `alarms` channel (system channel settings) | PASS: row Off; the row opens the `alarms` channel page; the edit form shows "Alarms are off — this reminder will notify instead."; a new Alarm reminder fired as a notification on `reminders` (no alarm screen); unblocking → On, native alarms back |

Notes from the run:
- The edit form's inline "Open Settings ›" (alarms off) still opens the app details page, not the targeted
  `openAlarmSettings` deep link that the Settings row uses.
- "In 30 min" + Repeat Daily: the Add button said "3:41 AM today" but the first occurrence was tomorrow (the
  quick time carries seconds, so today's 03:41:00 is before `startsAt`). Not alarm-specific; follow-up.
- The channel page shows Sound "Default notification sound" although the channel's sound is
  `content://settings/system/alarm_alert` (system label only); "Override Do Not Disturb" is off.

## Real Android device checks

Run a release build on at least one Pixel and one OEM phone (Samsung / Xiaomi) with Android 12+.

1. **Play Console declarations:** `USE_EXACT_ALARM` must be declared as a core alarm/reminder function (Play policy;
   otherwise switch to `SCHEDULE_EXACT_ALARM` + the request flow). `USE_FULL_SCREEN_INTENT` on Android 14+ is only
   auto-granted to alarm/calling apps — complete the full-screen intent declaration; if refused, users must allow it
   (our row deep-links there).
   - **Play-policy fallback for exact alarms:** `USE_EXACT_ALARM` is only allowed when alarm-clock / timer /
     calendar is the app's core functionality. If Play rejects it, drop `USE_EXACT_ALARM` from the config plugin and
     remove `android:maxSdkVersion="32"` from `SCHEDULE_EXACT_ALARM` (so it is requested on every API level). No other
     change is needed: without the grant `getAuthorization()` is `denied`, Alarm reminders fall back to
     notifications, and Settings → Alarms "Off — Open Settings" opens `ACTION_REQUEST_SCHEDULE_EXACT_ALARM` (the
     EXACT_ALARMS target).
   - **`USE_FULL_SCREEN_INTENT` Play Console declaration:** fill in the full-screen intent declaration (Policy → App
     content) for Android 14+; without it the permission is not pre-granted and users must allow it (the
     FULL_SCREEN target of the same row).
2. **Doze:** with the screen off for 1 h+ (`adb shell dumpsys deviceidle force-idle` to speed it up), an alarm still
   rings on time (`setAlarmClock` is exempt from Doze).
3. **OEM battery savers:** Xiaomi (Autostart off, battery saver "restrict"), Samsung (Sleeping / Deep sleeping apps),
   Huawei (App launch "manage automatically"): swipe the app away, wait, check it rings and survives reboot. Document
   the settings users must change if it does not.
4. **Opening the notification shade silences the insistent sound** (platform FLAG_INSISTENT behaviour; accepted, no
   foreground service). The alarm stays until acted on or auto-stopped after 5 min. Revisit an FGS if ringing feels weak.
5. **Unlocked and in use:** the alarm shows as a heads-up notification, not the full-screen screen (Android
   behaviour); sound still plays; the buttons work.
6. **No direct boot:** with a PIN/pattern, reboot overnight and do not unlock → alarms are not re-registered until
   the first unlock, so an alarm due before unlock is missed (accepted for v1; follow-up: device-protected storage +
   `directBootAware` BootReceiver). Confirm the behaviour and that everything returns after unlock.
7. **System locale change** (app language = System) does not trigger an alarm re-sync; scheduled alarms keep the
   old labels until a later re-sync (an in-app language/theme/palette change, a reminder change, or a relaunch).
   Check the alarm screen language after changing the system locale, before and after reopening the app.
8. **Muted channel / blocked channel group** is not detected (only a blocked `alarms` channel = `IMPORTANCE_NONE`).
   Check what the user sees if the `alarms` channel sound is set to silent.
9. **notDetermined:** on a fresh install, Settings shows the Alarms row as not asked until the first Alarm save;
   verify via the expo private prefs key `expo.modules.permissions.asked` that the POST_NOTIFICATIONS prompt
   (ours or the Notifications one) flips it to asked.
10. **Pre-API-27 lock flags** (minSdk 24): on an Android 7/8.0 device the alarm screen shows over the lock screen and
    turns the screen on (legacy window flags path).
11. **Do Not Disturb:** with DND on (alarms allowed, the default) the alarm still sounds (`USAGE_ALARM`); with
    "alarms" disallowed in DND, document the result.
12. **Notification Done with the app killed** (Plan 1 bug above) — re-test after the fix.
