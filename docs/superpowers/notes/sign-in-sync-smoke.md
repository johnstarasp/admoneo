# Sign-in & sync — smoke notes (Plan 3)

Date: 2026-12-04 · Branch `feat/plan-3-sign-in-sync`

## Setup done
- Firebase project `reminder-app-is26`: Google and Apple providers enabled (owner). Firestore `(default)` created in `eur3`; `firestore.rules` deployed (owner-only `users/{uid}/{reminders|occurrences}`).
- Android debug SHA-1 (React Native template debug keystore) registered on the Firebase Android app; `google-services.json` / `GoogleService-Info.plist` refreshed. **A release/upload keystore SHA-1 (and Play App Signing SHA-1) must be added before Play release (Plan 4).**
- Rules tests: `npm run test:rules` needs the global `firebase` CLI. The emulator needs **JDK 21+**, but builds stay on JDK 17: `scripts/test-rules.sh` uses the current `java` if it is 21+, else `$FIREBASE_JAVA_HOME`, `/opt/homebrew/opt/openjdk`, then `/usr/libexec/java_home -v 21+`, for that run only (fails with a message if none is found).

## Android emulator (API 37, debug build) — passed
| Check | Result |
|---|---|
| Home sign-in card after ≥3 reminders; consent card wins when both apply | ✅ |
| Settings → Account: "Not backed up", Google button (no Apple button on Android) | ✅ |
| Google sign-in → "Backed up · last sync just now"; card disappears | ✅ |
| Clear app data → sign in → all 15 reminders restored | ✅ |
| New Alarm reminder (+1 h) → backed up → clear data → restored **and its alarm re-registered** (AlarmManager) | ✅ |
| Sign out: confirm dialog; reminders and alarm stay on phone; "Not backed up" | ✅ |
| Delete account: confirm dialog; local reminders stay; clear data + sign in again restores **0** (backup wiped) | ✅ |

Notes:
- The debug build asks for "nearby devices" (`ACCESS_LOCAL_NETWORK`): it comes from React Native's **debug** artifact (dev-server access), not from the app; release builds don't contain it.
- Android needs Kotlin **2.3.21** (`expo-build-properties` → `android.kotlinVersion`): Firebase Auth 25 (BOM 35.2.0) ships Kotlin 2.4 metadata, which the default Kotlin 2.2 compiler rejects.

## iPhone SE (iOS 26.4 simulator) — partial
| Check | Result |
|---|---|
| Home sign-in card | ✅ |
| Settings → Account with Apple + Google buttons | ✅ |
| Google sign-in on the simulator | ⏳ needs the owner to type Google credentials in the sign-in sheet |
| Apple sign-in | ⏳ needs the paid Apple Developer account (Sign in with Apple capability + provisioning) |
| Apple button dimmed/disabled read by VoiceOver while an account action runs | ⏳ device check |

Simulator builds: `npx expo run:ios` now stops with "No code signing certificates" (the Sign in with Apple entitlement). Build with
`xcodebuild … -sdk iphonesimulator CODE_SIGN_IDENTITY="-" CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM=""` and `simctl install`. Do **not** use `CODE_SIGNING_ALLOWED=NO`: it drops entitlements and Keychain access fails (Firebase Auth and expo-notifications need it).

## Still to verify on real devices
- Apple sign-in, Apple token revocation on account deletion (paid Apple account).
- Two phones on one account: edit on one, foreground the other → converges; Done offline survives.
- Offline edit (airplane mode) → pushed when back online.
