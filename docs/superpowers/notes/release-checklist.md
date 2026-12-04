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
   On a free GitHub plan Pages cannot be enabled while the repo is private: make the repo public, enable Pages (Source: GitHub Actions), then run the Pages workflow by `workflow_dispatch` (the merge push may already have run it and failed while Pages was off).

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

- iOS: the `@react-native-firebase/crashlytics` config plugin adds the "[RNFB] Crashlytics Configuration" build phase (seen in the generated Xcode project), which runs the Crashlytics symbol upload during builds. Confirm it in the first EAS build log, and with the test crash below.
- Android: the generated `android/app/build.gradle` applies `com.google.firebase.crashlytics`. Minification is off, so Java/Kotlin stack traces are readable as-is and no mapping file is needed. If minification is turned on later, verify mapping upload before shipping.
- Android C/C++ native crashes (Hermes / React Native `.so` libraries) are NOT symbolicated unless NDK symbol upload is configured (`firebaseCrashlytics { nativeSymbolUploadEnabled true }` in Gradle, via a config plugin). This is an optional follow-up and is not set up.
- Test crash: use a release build (preview or production profile) with no debugger attached, built with `EXPO_PUBLIC_DIAGNOSTICS_SMOKE` so the Settings smoke-test action is available. It calls `crashForSmokeTest()` in `src/services/diagnostics.ts`, which runs `crash(getCrashlytics())` only when diagnostics consent is granted. Grant consent, trigger the crash, relaunch the app so the report is sent, then confirm in Firebase Crashlytics (it can take a few minutes) that the report appears with readable frames.

## 6. Google Play

- Declarations: `USE_EXACT_ALARM` (alarm clock style reminders are the app's core function), `USE_FULL_SCREEN_INTENT` (the ringing reminder screen over the lock screen).
- Data safety form: fill it in from [`store/privacy-answers.md`](../../../store/privacy-answers.md) (the source of truth, derived from the published policy). Listing texts: `store/en|el/google-play.md`.
- Partial deletion: users can delete individual reminders in the app; after account deletion, opt-in diagnostics remain with Google until they expire (Crashlytics 90 days, Analytics 2 months).
- Ads: the app declares no advertising ID (the AD_ID permissions are blocked in `app.json`).
- Add the privacy policy and account deletion URLs.

## 7. App Store

- Review notes: explain the alarm permission (AlarmKit, iOS 26+) is used only to ring user-created reminders; Sign in with Apple is offered alongside Google; account deletion is in-app (Settings, delete account) and also described at the account deletion URL; the app works fully without an account.
- Provide a demo path (no sign-in required) so reviewers can create a reminder.
- App Privacy form: fill it in from [`store/privacy-answers.md`](../../../store/privacy-answers.md) (the source of truth, derived from the published policy). Listing texts: `store/en|el/app-store.md`.
- Add the privacy policy URL and the Sign in with Apple capability (paid account).
