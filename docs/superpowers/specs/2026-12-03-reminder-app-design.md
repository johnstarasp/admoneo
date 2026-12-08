# Reminder App: Design

Date: 2026-12-03 · Status: **approved by owner** (2026-12-03)

## 1. Intent and why

Many people use phone **alarms** as a memory aid: when something comes up that they must do later, they set an alarm for it. The Clock app is a poor tool for this. Alarms have no useful name or notes, there's no list of "things I need to do", nothing can be marked done, and you can't see how often you snoozed something.

This app makes that habit fast and pleasant: capture a thing → it **rings like a real alarm** (or notifies) at the right time with its name → see everything in one list → mark done. The feature set is deliberately small, so **it has to feel excellent**: very fast, easy, friendly and modern-looking.

Target: published on the **App Store and Google Play**. **iPhone ships first** (target device: iPhone SE 2nd gen and newer, iOS 26 / AlarmKit capable); Android follows once its alarm screen and Play permission declarations are done. Code stays cross-platform from day one. No fixed deadline.

## 2. Goals

- Add a reminder in ~3 taps for the common case (type name → time chip → Add).
- Each reminder alerts by **Alarm**, **Notification**, or **Both**. Alarm = rings like a real alarm, breaking through silent/Focus.
- One-time and **repeating** reminders.
- Home screen shows what's next and everything else by day; mark done in one tap or swipe.
- Track **snooze count** per occurrence; a **History** screen of past occurrences.
- Works fully **offline and without an account**; optional Sign in with Apple / Google backs up and syncs to Firebase.
- English and Greek (EN/EL); light and dark themes.
- Instant feeling: no spinners for local data, 60fps lists and animations.
- Crash and error reporting via Sentry.

## 3. Non-goals (this version)

- **No AI.** The reminder name is exactly what the user typed; the app never rewrites it. (Any AI must be free-to-run and good; on-device Apple Intelligence doesn't run on iPhone SE, and cloud AI has per-request cost.)
- No "smart quick-add" (parsing "tomorrow at 5" from text). Strong candidate for v2; free, offline, no AI.
- No ads (may come later; don't paint the layout into a corner, but build nothing for it).
- No sharing reminders between people, no lists/folders/tags, no location-based reminders, no widgets, no web app.
- No payments (Stripe plugin is installed but unused here).

## 4. Anti-goals (it would be a failure even if it "works")

- **An alarm that doesn't ring.** Reliability of firing beats every other feature.
- Forcing sign-in, or nagging so much it annoys the user.
- Slow or janky: visible loading on open, laggy list, slow sheet.
- A cluttered or generic-looking UI.
- Hard-coded colours/sizes scattered through screens, making restyling painful.

## 5. Constraints and facts

- **Stack already in repo:** Expo SDK **58** (`expo ~58.1.1`), React Native 0.88, React 19.3, Expo Router (routes in `src/app/`), typed routes, React Compiler on, Reanimated 4, Gesture Handler, `expo-glass-effect`, `expo-symbols`, `expo-image`. npm (`package-lock.json`). Follow `AGENTS.md`: read Expo v58 docs before touching any Expo API; install with `npx expo install`; run `npx expo lint` and `npx tsc --noEmit` before calling anything done.
- **iOS real alarms need AlarmKit (iOS 26+).** iPhone SE 2nd/3rd gen run iOS 26; SE 1st gen cannot. Third-party apps cannot create Clock-app alarms. On devices below iOS 26 the **Alarm** option is hidden and reminders fall back to notifications.
- **Expo has no official AlarmKit module.** Community packages exist (`react-native-alarm-scheduler`, `expo-alarm-kit`, `react-native-ios-alarmkit`, `react-native-nitro-ios-alarm-kit`) but are young; use them only as reference.
- **Native code ⇒ development builds** (`npx expo run:*` / `eas build --profile development`). No Expo Go. `ios/` and `android/` are generated (CNG); configure via `app.json` + config plugins only.
- **Android** real alarms: `AlarmManager.setAlarmClock` + full-screen intent. Play Store restricts exact-alarm and full-screen-intent permissions to genuine alarm/reminder apps; we qualify but must declare it in Play Console. Alarms must be re-registered after reboot / app update / time-zone change.
- **iOS notifications**: max 64 pending local notifications per app, so schedule a rolling window, not every future repeat.
- **App Store**: optional sign-in is right (don't force login when the app works without it). Offering Google sign-in on iOS requires also offering Sign in with Apple (we do). Offering accounts requires **in-app account deletion**. Privacy policy URL needed for both stores.
- **Font must support Greek.** Verified against Google Fonts metadata: Manrope supports Greek; many trendy fonts (Plus Jakarta Sans, Outfit, DM Sans, Geist, Sora, Montserrat) do not.

## 6. Approaches considered

### 6.1 Storage and sync

| | Approach | Trade-off |
|---|---|---|
| A | Firebase anonymous auth from first launch + Firestore offline cache; link Apple/Google later | Least code, one data store. But first launch needs network; native alarm actions (Done/Snooze while app is killed) can't easily write to Firestore; reads come via Firestore's cache (fast, not instant). |
| **B ✅ chosen** | **Local-first:** `expo-sqlite` is the source of truth; when signed in, background sync to Firestore (last-write-wins) | Fastest reads, fully offline, no-account mode is natural, native alarm actions write to the same local DB. Cost: we own sync logic (a few extra days). |
| C (rejected) | Local store before sign-in, migrate to Firestore on sign-in | Two storage paths plus a risky one-time migration. |

**Chosen: B**, because the owner's top priorities are speed and reliability.

### 6.2 Alarm engine

| | Approach | Trade-off |
|---|---|---|
| A | Depend on a community package | Fast start, but immature; a break on an OS update means missed alarms and we wait on a stranger. |
| **B ✅ chosen** | **Own local Expo module** (`modules/alarm-engine`): Swift/AlarmKit + Kotlin/AlarmManager, with our own Android full-screen ringing Activity | Full control of the app's most critical path; Done/Snooze actions write straight into the local DB. Cost: more upfront native work. |

Regular notifications use **`expo-notifications`** (with Done/Snooze action buttons via notification categories).

## 7. Product decisions

### 7.1 Screens

**Home** (A+B hybrid, approved in mockups; Stitch project "Reminder App – Home"):
- Large title "Reminders" + date and "N today" subtitle; settings button top-right (no avatar photo).
- **"Next up" hero card**: next pending occurrence with alert-type label, title, live-ticking countdown, time, snooze count, buttons **✓ Done · +10 min · Edit**. Hidden when nothing is upcoming.
- Sections **Today / Tomorrow / Later**, grouped iOS-style rows: round checkbox, title, time + meta ("every day", "snoozed 2×"), trailing icons: ⏰ alarm · 🔔 notification · ↻ repeats (icons always present; colour is never the only signal).
- Done items stay in Today faded + struck through, then drop off the list next day.
- Overdue (time passed, not done) items stay at the top of Today with the time in the alarm colour. *(Designer's call; see §10.)*
- **Swipe right = Done, swipe left = Snooze / Delete**, with haptics; small celebratory animation on Done.
- Large floating **+** button (Liquid Glass on iOS 26 via `expo-glass-effect`, solid fallback elsewhere).
- Empty state: friendly illustration-free message + prominent Add.

**Add / Edit** (bottom sheet):
- Title field autofocused; optional note.
- **When** chips: In 30 min · In 1 h · Tonight 20:00 · Tomorrow 9:00 · Pick… (date/time picker). If "Tonight 20:00" is already past, it becomes "Tomorrow 20:00".
- **Alert me with**: segmented Alarm / Notification / Both. Defaults to the Settings default; the sheet remembers the last choice. Alarm/Both hidden on iOS < 26.
- **Repeat**: Never · Daily · Weekdays · Weekly (pick days) · Monthly (same day-of-month) · Custom days.
- **Snooze length**: default 10 min (5/10/15/30).
- Primary button reads e.g. "Add · 18:00 today".

**Reminder detail**: title, note, schedule, alert mode, history of recent occurrences with snooze counts, **Stop repeating**, Delete.

**History** (owner-approved): opened from a clock icon in the Home header.
- All past occurrences grouped by day (Today, Yesterday, Mon 1 Dec…), newest first.
- Row: title, time, outcome (✓ Done at 18:12 / Missed / Skipped), snooze count.
- Filter **All · Done · Missed** + search by title. Tap → Reminder detail.
- Retained 90 days locally (older pruned automatically); synced when signed in.
- Future items are not here; Home's Today / Tomorrow / Later covers them.

**Ringing**:
- iOS: Apple's AlarmKit UI (we set title, tint, Snooze/Stop). Tapping opens the app on that reminder with Done ready.
- Android: our full-screen Activity: big time, title, note, snooze count, **✓ Done · Snooze N min · Stop**.
- Notification mode: notification with **Done** and **Snooze** actions on both platforms.

**Settings**: account (backup status, Sign in with Apple/Google, sign out, **delete account**), default alert mode (Notification on a new install), default snooze length, theme (System/Light/Dark), language (System/English/Ελληνικά), notification/alarm permission status with a fix-it link, privacy policy, version.

**Onboarding**: none beyond permission prompts, asked in context (first time the user chooses Alarm/Notification), not at launch.

### 7.2 Behaviour rules

- **Done on a one-time reminder** completes it.
- **Done on a repeating reminder** completes only that occurrence; the next one is still scheduled. **Stop repeating** ends the series.
- **Alert mode "Both"** (owner decision, 2026-12-08, replacing the earlier "alarm first, notification after Stop"): the **alarm rings and the notification arrives at the same time**. The notification (Done/Snooze) stays in Notification Center / on the lock screen however the alarm was dismissed. Done or Snooze from either clears both.
- **Snooze** (from alarm, notification, swipe, or "+10 min" on the hero card) re-schedules that occurrence by its snooze length and increments the occurrence's `snoozeCount`.
- **Stop** (alarm dismissed without Done) silences it; the occurrence stays pending/overdue until marked done.
- **Missed repeats:** when the next occurrence of a repeating reminder becomes due, any earlier still-pending occurrence is closed as `missed` (visible in Reminder detail history, not on Home). Home therefore shows at most one row per repeating reminder. One-time reminders stay overdue until done/deleted.
- **Edit** always edits the whole reminder/series (future occurrences re-derive; past history kept).
- **Delete** on a one-time reminder deletes it. On a repeating reminder it asks: **Skip this one** (occurrence → `skipped`) or **Delete reminder** (whole series, with tombstone).
- Repeating reminders follow **local wall-clock time** (09:00 stays 09:00 across DST and time-zone changes).
- Editing a reminder reschedules its future alarms/notifications immediately.

### 7.3 Sign-in encouragement (never blocking)

- After the 3rd reminder is created, a dismissible card at the top of Home: "Back up your reminders. Sign in with Apple / Google."
- If dismissed, it reappears at most twice more, ≥7 days apart; then only in Settings.
- Settings always shows "Not backed up" / "Backed up · last sync …".
- On first sign-in, local reminders upload to that account. Signing in on a new phone downloads them and schedules alarms locally.
- Sign-out: keep local data on the device (the user chose to sign out, not to delete). *(Designer's call; see §10.)*

### 7.4 Visual design system

- **Font:** Manrope (bundled via `expo-font`, weights 500/600/700/800), tabular numbers for times and countdowns.
- **Key colour:** Apple **systemOrange**, `#FF9500` light / `#FF9F0A` dark. Following Apple HIG: one tint, neutral backgrounds (iOS grouped `#F2F2F7` / black `#000` with `#1C1C1E` cards), tint only on primary actions and status.
- Semantic accents: alarm = systemRed, notification = systemBlue, repeat = systemPurple, done = the tint (or systemGreen; finalise in tokens).
- Every colour needs light, dark and increased-contrast values. Respect Dynamic Type / font scaling, ≥44pt touch targets.
- **Tokens are the single source of truth** (the owner explicitly requires this, so restyling = changing one place):
  - `src/theme/palette.ts`: raw colours only.
  - `src/theme/colors.ts`: semantic roles (`tint`, `onTint`, `background`, `card`, `text`, `textMuted`, `separator`, `alarm`, `notification`, `repeat`, `done`, …) × light/dark (+ high contrast).
  - `src/theme/typography.ts`: named text styles (`largeTitle`, `title`, `body`, `caption`, `countdown`, …) referencing one font-family constant.
  - `src/theme/spacing.ts`, `radii.ts`, `shadows.ts`, `motion.ts` (durations/springs).
  - A `useTheme()` hook exposes the resolved theme; components never import raw palette values.
  - ESLint rule forbids hex/rgb literals and raw font names outside `src/theme/`.
  - Replace the template's `src/constants/theme.ts`.
- **Android (owner-approved):** same brand identity on both platforms (orange tint, Manrope, chip colours, layouts). No Material You wallpaper colours. Platform-native *behaviour*: Material-style neutral surfaces (e.g. softer dark grey instead of pure black), ripple touch feedback, edge-to-edge, system back gesture; Liquid Glass only on iOS 26 with solid fallback elsewhere. Per-platform values live in the theme tokens (`Platform.select` inside `src/theme/`), never in screens.

### 7.5 Languages

- EN and EL from day one; follows device language, overridable in Settings.
- All strings in translation files, no literals in components. Dates/times formatted with locale (e.g. "Τετ, 3 Δεκ"); 24h/12h follows device setting.
- Greek text is often longer: layouts must not truncate key labels.

## 8. Architecture

### 8.1 MVVM (owner requirement)

- **Model**: domain types + pure logic (recurrence expansion, next-occurrence, snooze rules) in `src/domain/`; data access through **repositories** (`src/data/`) over SQLite; services for sync, auth, scheduling, telemetry.
- **ViewModel**: one hook per screen (`useHomeViewModel`, `useEditReminderViewModel`, …) in `src/features/<feature>/`, exposing state + intent functions; no JSX, no direct SQLite/Firebase/native calls.
- **View**: screens in `src/app/` are thin. They wire a ViewModel to presentational components in `src/components/` / `src/features/<feature>/components/`.
- Dependency direction: View → ViewModel → (domain, repositories, services). Domain has no React/Expo imports and is fully unit-testable.

### 8.2 Data model (local SQLite; mirrored in Firestore under `users/{uid}/…`)

- **Reminder**: `id` (UUID), `title`, `note?`, `alertMode` (`alarm` | `notification` | `both`), `schedule` (one-time `dueAt` **or** recurrence `{ kind: daily|weekdays|weekly|monthly|customDays, daysOfWeek?, dayOfMonth?, timeOfDay }`), `snoozeMinutes`, `status` (`active` | `completed` | `stopped`), `createdAt`, `updatedAt`, `deletedAt?` (tombstone for sync).
- **Occurrence**: `id`, `reminderId`, `scheduledAt` (original), `fireAt` (after snoozes), `status` (`pending` | `done` | `missed` | `skipped`), `snoozeCount`, `completedAt?`, `updatedAt`, `deletedAt?`.
- **Settings / app state** (local only, e.g. key-value): theme, language, default alert mode/snooze, sign-in prompt state.

### 8.3 Scheduling

- A **Scheduler** service reconciles desired state (active reminders' upcoming occurrences) with what is registered in the OS. It runs on app start/foreground, after every mutation, after sync pulls, and (Android) on boot / time-change / package-replaced.
- Rolling window: register only the next N occurrences per reminder / within a horizon, so the iOS 64-notification cap is never hit.
- **`modules/alarm-engine`** (local Expo module, config plugin for permissions/Info.plist `NSAlarmKitUsageDescription`, Android manifest entries):
  - `isSupported()`, `requestPermission()`, `schedule(alarm)`, `cancel(id)`, `listScheduled()`.
  - iOS: AlarmKit alarms with title, tint, Snooze/Stop; App Intents for buttons.
  - Android: `setAlarmClock`, ringing foreground service + full-screen Activity, boot receiver.
  - Native Done/Snooze/Stop actions write the result to the **same SQLite file** (or a small shared pending-actions table) so state is correct even if JS never runs; JS reconciles on next launch.
- Notifications: `expo-notifications` with a category providing Done/Snooze actions.

### 8.4 Sync (when signed in)

Scope (designer's call): **backup/restore + eventual sync**. Changes push in the background and pull on launch/foreground. If two devices are signed in, each schedules its own alarms and converges on next open; there is **no** server push to silence the other device in real time (no Cloud Functions / silent push in v1).

- Firestore: `users/{uid}/reminders/{id}` and `users/{uid}/occurrences/{id}`; security rules: owner-only read/write.
- Push: local changes queued (dirty flag / outbox) and pushed when online. Pull: listener/delta by `updatedAt`. Conflict: **last-write-wins by `updatedAt`**; deletes are tombstones.
- Firebase via `@react-native-firebase` (app, auth, firestore) with its Expo config plugins. Auth: Apple (`expo-apple-authentication`) and Google (`@react-native-google-signin/google-signin`), exchanged for Firebase credentials. Account deletion deletes the Firestore data and the Firebase user.

### 8.5 Telemetry

- `@sentry/react-native` with source maps / debug symbols uploaded in EAS builds; release + environment tags. No PII in events (reminder titles are user content; don't send them).

## 9. Engineering standards (owner requirements)

- Strict React Native / TypeScript best practices: `strict` TS, no `any`, typed routes, ESLint clean.
- **try/catch only where necessary**: at real I/O boundaries (native module calls, SQLite, network/Firebase, sync). Domain code is pure and doesn't throw for expected cases; it returns typed results. Unexpected errors go to an error boundary + Sentry.
- Performance: local reads from SQLite with no loading spinners; virtualised lists; Reanimated for animations on the UI thread; memo-friendly components (React Compiler is on); fonts and splash loaded before first paint; avoid re-renders from the countdown (tick only the countdown component).
- Accessibility: screen-reader labels on all controls, Dynamic Type, contrast ≥ 4.5:1, reduced-motion respected.
- Tests: unit tests for domain logic (recurrence, snooze, next-up selection, sync merge) written test-first; repository tests on SQLite; manual device test checklist for alarms (silent mode, Focus, locked, killed app, reboot, DST/time-zone change).
- Prefer Expo modules over third-party; every new library justified.

## 10. Calls made by the designer (owner should glance at these)

- Overdue items stay at the top of Today, time shown in alarm colour.
- Sign-out keeps local data on the device.
- Done items disappear from Home the next day (history visible in Reminder detail).
- "+10 min" on the hero card counts as a snooze.
- Minimum OS versions: whatever Expo SDK 58 requires; Alarm mode gated at runtime on iOS 26.
- Sync is backup/restore + eventual sync; no real-time cross-device silencing (§8.4).
- Missed repeating occurrences auto-close as `missed`; Home shows one row per repeating reminder (§7.2).
- Edit = whole series; Delete on a repeat offers "Skip this one" / "Delete reminder" (§7.2).

## 11. Accounts and setup (owner answers)

| Item | Status | Plan |
|---|---|---|
| Apple Developer Program | Not yet; owner will create | Needed for Sign in with Apple, AlarmKit on device, TestFlight/App Store. Order work so local/simulator-safe parts come first. |
| Google Play Console | Not yet; owner will create | Needed before Android release only. |
| Firebase | Owner has an account | Create a **new Firebase project** for this app **via the Firebase CLI**; register iOS + Android apps; enable Auth (Apple, Google) and Firestore; deploy security rules from the repo. |
| Sentry | To create | Create a new Sentry project (React Native) and wire DSN + source-map upload. |
| Privacy policy | To create | Host on **GitHub Pages** (EN + EL); link from Settings and store listings. |

## 12. Left to the builder

- Exact libraries for: i18n (e.g. `i18next` + `expo-localization`), list virtualisation, SQLite query layer/migrations, bottom sheet, state container for ViewModels. Each choice must be justified against Expo v58 docs.
- Folder layout details beyond §8.1.
- Rolling-window size N / horizon.
- Exact token values for spacing/radii/typography scale, high-contrast colours.
- Copy (EN/EL strings), empty-state wording, app icon and splash (in the System Orange identity).
- EAS build profiles, bundle identifiers, store listing assets.

## 13. Visual references

- Mockups (local, git-ignored): `.superpowers/brainstorm/*/content/`: `look-and-feel.html`, `colors-v3-apple.html` (option A), `add-and-alarm.html`.
- Google Stitch project "Reminder App – Home" (id `8359611932483291094`).
