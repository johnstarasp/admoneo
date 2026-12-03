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
