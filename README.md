# Pawke

*Pawke* (say "poke"): a nudge with a paw. A cat that reminds you.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Platforms: iOS | Android](https://img.shields.io/badge/platforms-iOS%20%7C%20Android-lightgrey.svg)
![Expo SDK 58](https://img.shields.io/badge/Expo%20SDK-58-000020.svg)

Many people use phone alarms as a memory aid: something comes up, so they set an alarm for later. The Clock app is a poor
tool for that: alarms have no useful name or note, there's no list of what's left to do, and nothing can be marked done.
Pawke turns that habit into a small, fast reminder app. You type what to remember, pick a time, and it **rings like a
real alarm** (or sends a notification) with that name on screen. Every reminder sits in one list where you mark it done.
It works fully offline and without an account. Signing in is optional and only backs up and syncs your reminders.

<p>
  <img src="docs/screenshots/ios-home-light.png" height="360" alt="Home screen, light theme (iPhone)">
  <img src="docs/screenshots/ios-home-dark.png" height="360" alt="Home screen, dark theme (iPhone)">
  <img src="docs/screenshots/ios-add.png" height="360" alt="New reminder sheet (iPhone)">
  <img src="docs/screenshots/android-add.png" height="360" alt="New reminder sheet (Android)">
  <img src="docs/screenshots/android-alarm.png" height="360" alt="Full-screen alarm (Android)">
</p>
<p>
  <img src="docs/screenshots/ios-settings.png" height="360" alt="Settings with the account section (iPhone)">
  <img src="docs/screenshots/ios-history.png" height="360" alt="History screen (iPhone)">
  <img src="docs/screenshots/ios-home-el.png" height="360" alt="Home screen in Greek (iPhone)">
  <img src="docs/screenshots/android-home.png" height="360" alt="Home screen (Android)">
</p>

Screenshots were taken on the iPhone SE (iOS 26.4) simulator and an Android API 37 emulator, using demo data.

## Features

- **Quick add**: a title and a time chip (In 30 min, In 1 h, Tonight, Tomorrow, or Pick…) is all it takes.
- **Alarm, Notification, or Both.** Alarms use the system alarm path, which is meant to ring through silent mode
  (real-device checks are pending, see [Testing](#testing)): AlarmKit on iOS 26+, and on Android a full-screen alarm
  screen over the lock screen. Both rings the alarm, and if you stop it without marking it
  done, a notification stays until you do.
- **Repeats**: daily, weekdays, weekly, monthly, or custom days. Repeats follow local wall-clock time, so 09:00 stays
  09:00 across daylight-saving and time-zone changes.
- **Done / Snooze** from the alarm, the notification, a swipe, or the "Next up" card. Each occurrence keeps its own
  snooze count.
- **History** of past occurrences (done, missed, skipped) with filters and search. History is kept for 90 days.
- **Optional sign-in** with Google, or Apple on iOS. It backs up and syncs your reminders. Accounts can be deleted
  in the app.
- English and Greek; light and dark themes; colours follow the system's increased-contrast
  setting; screen-reader labels.
- Crash and usage reports only after you opt in. They carry counts and enums, never reminder text.

## Tech stack

- **Expo SDK 58**, React Native 0.88, React 19.3, TypeScript (strict). Expo Router with typed routes. React Compiler
  is on.
- Reanimated 4, Gesture Handler, FlashList 2, `expo-glass-effect` (Liquid Glass on iOS 26), and the Manrope font.
- `expo-sqlite` for local storage and `expo-notifications` for notifications. The alarm module is a local Expo module
  written in **Swift (AlarmKit)** and **Kotlin (AlarmManager)**.
- React Native Firebase: Auth, Firestore, Crashlytics, Analytics. Sign-in through
  `@react-native-google-signin/google-signin` and `expo-apple-authentication`.
- i18next for EN/EL. Jest 30 and React Native Testing Library for tests, `better-sqlite3` for repository tests, and
  `@firebase/rules-unit-testing` with the Firestore emulator for the security rules.
- EAS Build and Submit ([`eas.json`](eas.json)). `ios/` and `android/` are generated from [`app.json`](app.json) and
  config plugins (Continuous Native Generation), so they aren't committed.

## Architecture

```mermaid
flowchart LR
  View["Screens<br/>src/app"] --> VM["ViewModels<br/>src/features/*"]
  VM --> Domain["Domain (pure)<br/>src/domain"]
  VM --> Services["Services<br/>src/services"]
  Services --> Repos["Repositories<br/>src/data"]
  Repos --> SQLite[("SQLite<br/>source of truth")]
  Services --> Alarm["alarm-kit module<br/>Swift / Kotlin"]
  Services --> Sync["Sync engine"]
  Sync <--> Firestore[("Firestore<br/>users/{uid}")]
```

- **MVVM.** Route files in [`src/app`](src/app) are thin views. Each screen has a ViewModel hook in
  [`src/features`](src/features) (for example `useHomeViewModel`) that exposes state and actions and has no JSX. Pure
  logic lives in [`src/domain`](src/domain) with no React or Expo imports: recurrence, next-up selection, snooze
  rules, alert planning, and sync merge rules. Repositories in [`src/data`](src/data) wrap SQLite.
- **Local-first.** SQLite on the device is the source of truth, so reads are instant and need no network or account.
  The schema is migrated with `PRAGMA user_version` (currently v4, in
  [`src/data/db/migrations.ts`](src/data/db/migrations.ts)).
- **Outbox + Firestore sync.** SQLite triggers add every inserted or updated reminder and occurrence to a
  `sync_outbox` table. When the user is signed in, the [sync engine](src/services/sync/sync-engine.ts) **pulls, then
  pushes the outbox**. Runs are debounced, run one at a time, and back off after failures. Merge rules
  ([`src/domain/sync-docs.ts`](src/domain/sync-docs.ts)):
  - Reminders: last write wins by `updatedAt`. Deletes are tombstones.
  - Occurrences: progress beats recency. Versions are compared by status (pending < missed < done = skipped), then
    by snooze count, and only then by `updatedAt`. A row planned later on another device therefore can't undo
    something you already did.
- **Alarm module** ([`modules/alarm-kit`](modules/alarm-kit)): a local Expo module with a config plugin for
  permissions and usage strings.
  - **iOS:** AlarmKit alarms (iOS 26+, weak-linked) with Snooze/Stop App Intents.
  - **Android:** `AlarmManager.setAlarmClock`, a full-screen-intent alarm notification, an `AlarmActivity` ringing
    screen (Done, Snooze N min, Stop), and a boot receiver that re-registers alarms after a reboot.
  - Actions taken while JS isn't running are queued natively. The app applies each one exactly once the next time it runs.
- **Scheduling.** A composite scheduler reconciles the next few occurrences of each reminder with the OS. It runs on
  launch, on foreground, after every change, and after a sync. Without alarm permission (or below iOS 26), Alarm
  reminders fall back to notifications.
- **Security rules** ([`firestore.rules`](firestore.rules)): only the owner can read or write
  `users/{uid}/reminders` and `users/{uid}/occurrences`, writes are checked against a schema, and everything else is
  denied.

## Privacy

- Reminders are stored on the phone. When you sign in, they are also backed up to Firestore (`eur3`, Europe) under
  your account: title, note, schedule, status, and snooze counts.
- Firebase Auth keeps a user ID and the sign-in provider. With Google it also keeps the email, name, and profile photo
  link that Google shares. Sign in with Apple asks for no scopes, so Apple shares neither your name nor your email, and
  Firebase Auth keeps only the Apple user ID. The app itself stores none of these.
- Crashlytics and Analytics run only after you opt in, and send counts, enums, and basic device info only, never titles,
  notes, or ids.
- No ads, no tracking, no data sold. Deleting your account in the app removes the backup and the account. Your local
  reminders stay on the phone.

Read the full [privacy policy](https://johnstarasp.github.io/admoneo/privacy/) (EN/EL) and the
[account deletion page](https://johnstarasp.github.io/admoneo/delete-account/). The page sources are in [`site/`](site), and the store
listing texts are in [`store/`](store).

## Testing

| Suite | Command | Count |
|---|---|---|
| Unit and component tests (domain, repositories on SQLite, services, sync, ViewModels, screens, config plugin) | `npm test` | 900+ tests |
| Firestore security rules on the emulator | `npm run test:rules` | ~20 tests |
| Kotlin unit tests for the alarm module (planner, store, authorization, alarm screen) | `cd android && ./gradlew :alarm-kit:testDebugUnitTest` (after `npx expo prebuild`) | ~40 tests |

Smoke tests on simulators were driven with Maestro, adb, and `simctl`. The results are recorded in
[`docs/superpowers/notes`](docs/superpowers/notes):

| Area | iPhone SE simulator (iOS 26.4) | Android emulator (API 37) |
|---|---|---|
| Alarm rings, Snooze, Done, Both → Stop → notification | ✅ | ✅ (also over the lock screen, after a reboot, and after a time-zone change) |
| Google sign-in, backup, restore, sign-out, account deletion | ⏳ needs owner credentials on the simulator | ✅ |
| Sign in with Apple | ⏳ needs a paid Apple Developer account | n/a |
| Real devices (silent mode, Focus/DND, Doze, OEM battery savers, two phones on one account) | ⏳ pending | ⏳ pending |

The device checklists are in [`alarmkit-spike.md`](docs/superpowers/notes/alarmkit-spike.md) and
[`sign-in-sync-smoke.md`](docs/superpowers/notes/sign-in-sync-smoke.md).

## Running locally

Requirements: Node with npm, Xcode with the iOS 26+ SDK and/or Android Studio, **JDK 17** for Android builds, and for the
rules tests the Firebase CLI plus JDK 21+ (picked up automatically by [`scripts/test-rules.sh`](scripts/test-rules.sh)).
The app uses native code, so it runs in a development build, not Expo Go.

```bash
npm install
npx expo run:android      # build and install a development build on an emulator/device
npx expo run:ios          # see the note below
npx expo start --dev-client
npm test                  # Jest
npm run test:rules        # Firestore rules on the emulator
npx tsc --noEmit && npx expo lint
```

The Sign in with Apple entitlement needs a signing certificate, so `npx expo run:ios` stops without one. For the
simulator, build ad-hoc signed with `xcodebuild … -sdk iphonesimulator CODE_SIGN_IDENTITY="-"` and install with
`xcrun simctl install` (details in [`sign-in-sync-smoke.md`](docs/superpowers/notes/sign-in-sync-smoke.md)).
Release steps are in [`release-checklist.md`](docs/superpowers/notes/release-checklist.md).

## Project docs

The design and its implementation plans are kept with the code:

- [`docs/superpowers/specs`](docs/superpowers/specs): the product and technical design.
- [`docs/superpowers/plans`](docs/superpowers/plans): step-by-step plans (core app, telemetry, iOS alarms, Android
  alarms, sign-in and sync, store readiness).
- [`docs/superpowers/notes`](docs/superpowers/notes): spike findings, smoke-test results, and the release checklist.

## License

[MIT](LICENSE)
