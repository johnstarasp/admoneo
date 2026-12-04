# Release checklist (Admoneo)

Owner steps come first; nothing here talks to expo.dev, Apple, Google or Firebase until the owner has approved it. Run EAS CLI as `npx eas-cli@latest <command>`.

## 1. Owner setup (one time)

1. Paid Apple Developer account (needed for the Sign in with Apple capability, TestFlight and the App Store).
2. Google Play Console developer account.
3. Expo account; approve creating the EAS project.
4. `npx eas-cli@latest init` (writes the project id into `app.json`; commit it).
5. `npx eas-cli@latest credentials`: let EAS manage the iOS certificates/profiles and the Android upload keystore.
6. Enable GitHub Pages for the `site/` pages, so these URLs resolve before submitting:
   - Privacy policy: https://johnstarasp.github.io/admoneo/privacy/
   - Account deletion: https://johnstarasp.github.io/admoneo/delete-account/
   Put both into App Store Connect and the Play Console.

## 2. Firebase and keys

- Register the EAS upload keystore SHA-1 (`npx eas-cli@latest credentials`, Android) and, after the first Play upload, the Play App Signing SHA-1 (Play Console > App integrity) on Android app `1:131807257690:android:24f6f70885ae3c9d76e463` in the Firebase console. Download the refreshed `google-services.json` if it changes. Do this before testing Google sign-in on any release build; without it sign-in fails on release builds only.
- Firestore: point-in-time recovery and scheduled backups must stay OFF while the privacy policy says deletion cannot be undone.
- Analytics: confirm data retention in the Firebase console matches what the privacy policy states.

## 3. Build prerequisites

- Android builds need Kotlin 2.3.21 (already set through `expo-build-properties` in `app.json`; do not remove it).
- iOS simulator builds must be ad-hoc signed: `CODE_SIGN_IDENTITY="-"`. Never use `CODE_SIGNING_ALLOWED=NO` (it breaks the Firebase/AlarmKit frameworks at launch).
- `ios/` and `android/` are generated (CNG); never edit them by hand.
- App versions are remote (`appVersionSource: remote`); production builds auto-increment the build number / version code. Bump `expo.version` in `app.json` only for user-visible releases.

## 4. First builds

```bash
npx eas-cli@latest config --profile production --platform android --non-interactive   # sanity check, after step 1.4
npx eas-cli@latest build --profile development-simulator --platform ios   # simulator
npx eas-cli@latest build --profile development --platform android         # dev client apk
npx eas-cli@latest build --profile preview --platform all                 # internal testing
npx eas-cli@latest build --profile production --platform all              # store builds
npx eas-cli@latest submit --profile production --platform all             # after store listings exist
```

Fill the `submit.production` placeholders (iOS App Store Connect app id / Apple team; Android service account key path) only through the owner's own credentials; never commit keys.

## 5. Crash symbols and test crash

- iOS: the `@react-native-firebase/crashlytics` config plugin adds the Crashlytics dSYM upload build phase, so EAS cloud builds upload dSYMs automatically. Check the EAS build log for the "Upload Crashlytics symbols" phase; if a dSYM is missing, upload it manually with the Firebase `upload-symbols` script.
- Android: Crashlytics uploads a mapping file only when minification (R8/ProGuard) is on. In Expo it is off by default, so there is no mapping to upload; native and Hermes stack traces still symbolicate. If minification is ever enabled (`expo-build-properties` `enableMinifyInReleaseBuilds`), re-check that mapping uploads.
- Verify: install a preview build, accept analytics/crash consent, trigger a test crash (`crashlytics().crash()` from a temporary debug action; do not commit it), relaunch the app, and confirm in Firebase Crashlytics (can take a few minutes) that the report appears with readable frames. Remove the debug action.

## 6. Google Play

- Declarations: `USE_EXACT_ALARM` (alarm clock style reminders are the app's core function), `USE_FULL_SCREEN_INTENT` (the ringing reminder screen over the lock screen).
- Data safety form: reminders (title, note, schedule, status, snooze counts) stored in Firestore only when signed in; account email and provider via Firebase Auth; crash and analytics data only with opt-in consent; no ads, no data sold; data deletable in-app and via the account deletion URL.
- Ads: the app declares no advertising ID (the AD_ID permissions are blocked in `app.json`).
- Add the privacy policy and account deletion URLs.

## 7. App Store

- Review notes: explain the alarm permission (AlarmKit, iOS 26+) is used only to ring user-created reminders; Sign in with Apple is offered alongside Google; account deletion is in-app (Settings, delete account) and also described at the account deletion URL; the app works fully without an account.
- Provide a demo path (no sign-in required) so reviewers can create a reminder.
- App privacy labels must match the privacy policy; Analytics and Crashlytics collected only after consent.
- Add the privacy policy URL and the Sign in with Apple capability (paid account).
