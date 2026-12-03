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
