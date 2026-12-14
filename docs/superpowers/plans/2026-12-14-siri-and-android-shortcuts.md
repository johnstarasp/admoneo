# Siri actions and Android icon shortcuts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Five Siri / Shortcuts actions on iPhone (Add reminder, What's next, Mark next done, New note, Open notes) and two Android long-press icon shortcuts (New reminder, New note).

**Architecture:** Swift App Intents + one `AppShortcutsProvider` compiled into the main app target by a new config plugin. Read-only and Done intents work from the widget timeline in the App Group; intents that save open the app and leave a pending request in the App Group, which the alarm-kit module exposes to JS. Android shortcuts are a static `shortcuts.xml` written by a config plugin.

**Tech Stack:** Expo SDK 58 (CNG, config plugins), Swift AppIntents (iOS 16.4 floor), expo-router links, Jest, Maestro.

**Spec:** `docs/superpowers/specs/2026-12-14-siri-and-android-shortcuts-design.md`

## Global Constraints
- Never edit `ios/` or `android/` by hand; everything through config plugins and `app.json`.
- iOS deployment target stays 16.4; App Intents need no availability guards below that (AppIntents is iOS 16+).
- Voice phrases are English and each contains `\(.applicationName)`; titles and spoken answers in English and Greek, following the app's language.
- Saving always happens in JS (no reminder created in Swift).
- Component rules (AGENTS.md): constants in constants files, one component per file, arrow functions, pure views + containers, tests follow the split. No native prompts, no scroll bars.
- No titles, ids or category names in analytics; `analytics.event('reminder_created', { source: 'siri' })` style only.
- `npx tsc --noEmit`, `npx expo lint`, `npx jest` pass; only the targeted Maestro flows run.
- No Claude attribution in commits or PRs.

## Review Focus
- Siri "Add" when notifications were never allowed → must not save silently without asking; opens the prefilled sheet instead (Task 3 test).
- Spoken text with a time already past today ("at 6" said at 7 PM) → the parser's resolution decides (it rolls to tomorrow); never save a past one-off (Task 3 test).
- Pending request arrives while the app is already in the foreground on another screen, or twice (at-least-once) → handled once (Task 2/3 tests).
- What's next with an empty, stale or missing timeline (app never opened since install) → "Open Admoneo to see your reminders" style answer, no crash (Task 4 Swift test via the pure helper).
- Done on a reminder that isn't `doneable` (alarm or countdown) → nothing changes; Siri says it must be opened (Task 4).

---

### Task 1: Pending Siri requests: native queue + JS API

**Files:**
- Create: `modules/alarm-kit/ios/Siri/SiriRequestQueue.swift` (compiled by the pod and by the app target, Task 4)
- Modify: `modules/alarm-kit/ios/ExpoAlarmKitModule.swift`, `modules/alarm-kit/src/index.ts`, `modules/alarm-kit/src/AlarmKit.types.ts`, `modules/alarm-kit/mocks/*`
- Test: `modules/alarm-kit/__tests__/siri-requests.test.ts`

**Interfaces:**
- Produces (JS): `type SiriRequest = { id: string; kind: 'addReminder' | 'newNote' | 'openNotes'; text?: string; at: number }`; `toSiriRequest(raw: unknown): SiriRequest | null`; `pendingSiriRequests(): SiriRequest[]` (oldest first, invalid entries dropped); `clearSiriRequests(ids: string[]): void`.
- Produces (Swift): `enum SiriRequestQueue { static let keyPrefix = "reminderapp.siri.v1:"; static func add(kind: String, text: String?) ; static func pending() -> [[String: Any]]; static func remove(_ ids: [String]) }` — one key per request (UUID), App Group from `ExpoWidgetsAppGroupIdentifier`, like `WidgetDoneQueue`.

- [ ] Step 1: tests for `toSiriRequest` (valid kinds, missing id → null, unknown kind → null, text optional, non-string text dropped) and that `pendingSiriRequests` sorts by `at` and drops invalid rows from the mocked native.
- [ ] Step 2: run `npx jest modules/alarm-kit/__tests__/siri-requests.test.ts` → FAIL.
- [ ] Step 3: implement Swift queue + module functions `pendingSiriRequests`/`clearSiriRequests`, JS wrappers (Android/unsupported returns `[]`).
- [ ] Step 4: tests PASS.
- [ ] Step 5: commit `feat(siri): a queue for Siri requests that open the app`.

### Task 2: JS handler: route each request

**Files:**
- Create: `src/services/siri-requests.ts`, `src/services/__tests__/siri-requests.test.ts`
- Modify: `src/services/app-services.tsx` (drain with the widget Done drain, on launch and on return to foreground)

**Interfaces:**
- Consumes: Task 1 JS API.
- Produces: `applySiriRequests(deps: { route: (r: SiriRoute) => void; addReminder: (text: string) => Promise<'saved' | 'needsSheet'> }): Promise<void>`; `type SiriRoute = { to: 'home'; saved?: { title: string; whenLabel: string } } | { to: 'newReminder'; text: string } | { to: 'newNote' } | { to: 'notes' }`.
- Rule: requests are cleared natively only after handling; ids already handled in this run are skipped (at-least-once). Only the newest request is routed if several arrive; older add requests are still saved or ignored per Task 3.

- [ ] Step 1: tests: newNote → `{to:'newNote'}`; openNotes → `{to:'notes'}`; addReminder 'saved' → home with saved; 'needsSheet' → newReminder with the text; same id twice → handled once; a throw in addReminder keeps the request queued and reports via `telemetry.captureException`.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS.
- [ ] Step 5: wire into app-services; routing uses expo-router `router.push('/reminder/new?text=…')`, `router.push('/note/new')`, `router.navigate('/(tabs)/notes')`.
- [ ] Step 6: commit `feat(siri): open the right screen for a Siri request`.

### Task 3: Add reminder from spoken text

**Files:**
- Create: `src/services/siri-add-reminder.ts` + test; `src/features/home/components/SavedBanner.tsx` (pure view) + `SavedBannerContainer.tsx` (auto-hides after `SAVED_BANNER_MS = 3000`, in `src/features/home/constants.ts`) + view test.
- Modify: `src/app/reminder/new.tsx` (accept `text` param → initial title, quick-parse applied as when typed), `src/i18n/locales/{en,el}.json` (`siri.saved`: "Saved: {{title}} · {{when}}" / "Αποθηκεύτηκε: {{title}} · {{when}}").

**Interfaces:**
- Produces: `addReminderFromText(text: string, deps: { now: () => number; lang: Language; uses24h: boolean; notificationsGranted: () => Promise<boolean>; defaults: { alertMode: AlertMode; snoozeMinutes: SnoozeMinutes }; create: ReminderService['create'] }): Promise<{ outcome: 'saved'; title: string; at: number } | { outcome: 'needsSheet' }>`.
- Rules: `parseQuickAdd(text, { now, lang, uses24h })`; needsSheet when null, when the title left is empty, when a one-off `at <= now`, or when notifications aren't granted. Otherwise schedule `once` or the parsed repeat, user's default alert mode and snooze, note null. Analytics `reminder_created` with `source: 'siri'` only.

- [ ] Step 1: tests: "Call mom tomorrow at 6" → saved, title "Call mom"; "Πλήρωσε ρεύμα κάθε μήνα στις 5" (lang el) → saved with monthly repeat; "Buy milk" → needsSheet; notifications not granted → needsSheet; text that is only a time ("tomorrow at 6") → needsSheet.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS.
- [ ] Step 5: SavedBanner view test (title + when shown, accessibility role "alert"), container test (hides after 3000 ms with fake timers).
- [ ] Step 6: commit `feat(siri): save a spoken reminder, or open it filled in`.

### Task 4: Swift App Intents in the app target

**Files:**
- Create: `native/siri/AdmoneoShortcuts.swift` (provider), `native/siri/AddReminderIntent.swift`, `NextReminderIntent.swift`, `MarkNextDoneIntent.swift`, `NewNoteIntent.swift`, `OpenNotesIntent.swift`, `native/siri/SiriTimeline.swift` (pure: reads the Next reminders timeline entries, picks the current entry `date <= now`, newest, filters `done`, returns `(next: WidgetRow?, left: Int, later: WidgetRow?)`), `native/siri/en.lproj/AppShortcuts.strings` + `el.lproj` (titles); `plugins/with-siri.js` + `src/__tests__/with-siri.test.ts`.
- Modify: `app.json` plugins (`./plugins/with-siri.js`), `src/widgets/types.ts` + `widget-props.ts` (props gain `siri: { next: string; nextLater: string; allClear: string; doneOk: string; doneNeedsApp: string; empty: string }`, translated), locales.
- Modify: `modules/alarm-kit/ios/WidgetDone/*` → make `ReminderWidgetDone.complete` reachable from the intent without a second ObjC class: the plugin compiles only the `native/siri/*` files and `SiriRequestQueue.swift` into the app target; MarkNextDone calls a Swift copy-free path by `import ExpoAlarmKit` with `public` on `ReminderWidgetDone.complete` and `WidgetDoneQueue` (verify the import builds in Step 1; if it does not, the plugin instead compiles `WidgetDoneQueue.swift` only and the intent does the three Done steps itself).

**Interfaces:**
- Consumes: Task 1 Swift queue (`SiriRequestQueue.add`), widget timeline key `__expo_widgets_NextReminders_timeline` (check the registered widget name in `src/widgets/next-reminders.ts`), props `siri.*`.
- Phrases (English): Add: "Add a reminder in \(.applicationName)", "Remind me in \(.applicationName)"; Next: "What's next in \(.applicationName)", "My next reminder in \(.applicationName)"; Done: "Mark my next \(.applicationName) reminder done"; New note: "New note in \(.applicationName)"; Notes: "Show my notes in \(.applicationName)".
- AddReminderIntent: `@Parameter(title: "Reminder", requestValueDialog: "What should I remind you?") var text: String`, `openAppWhenRun = true`, `perform` → `SiriRequestQueue.add(kind: "addReminder", text:)`.

- [ ] Step 1: spike: prebuild in the worktree, `npx expo run:ios --configuration Release` on the iPhone 17 simulator; the app builds and `xcrun simctl spawn <udid> log` shows the provider; Shortcuts app lists the five actions.
- [ ] Step 2: plugin test: running `with-siri` on a fixture Xcode project adds the files to the app target's Sources (not the widget target), adds the strings files as variant groups, and is idempotent.
- [ ] Step 3: widget-props test: `siri` strings present and translated (en/el).
- [ ] Step 4: implement; PASS.
- [ ] Step 5: commit `feat(siri): five Siri and Shortcuts actions`.

### Task 5: Android icon shortcuts

**Files:**
- Create: `plugins/with-app-shortcuts.js`, `src/__tests__/with-app-shortcuts.test.ts`
- Modify: `app.json` plugins

**Interfaces:**
- Writes `res/xml/shortcuts.xml` (two static shortcuts: `new_reminder` → `reminderapp://reminder/new`, `new_note` → `reminderapp://note/new`, icons from the existing notification/vector assets or simple adaptive drawables), `values/strings.xml` + `values-el/strings.xml` labels ("New reminder"/"Νέα υπενθύμιση", "New note"/"Νέα σημείωση"), and `<meta-data android:name="android.app.shortcuts" android:resource="@xml/shortcuts"/>` on `.MainActivity`.

- [ ] Step 1: tests: manifest gets the meta-data once; strings in both languages; shortcuts XML has both intents with `android.intent.action.VIEW` and the app package as targetPackage.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS.
- [ ] Step 5: on the Pixel 8 emulator, long-press the icon: both shortcuts open the right screen.
- [ ] Step 6: commit `feat(android): New reminder and New note shortcuts on the app icon`.

### Task 6: Verify on devices
- [ ] iOS: Release build on the iPhone 17 simulator; run each action from the Shortcuts app (Siri voice can't be driven on the simulator): Add with "Call mom tomorrow at 6" saves and shows the banner; "Buy milk" opens the filled sheet; What's next and Done answer from the widget data; New note and Open notes land correctly; same in Greek app language.
- [ ] Maestro: a targeted flow `.maestro/e2e/<n>-siri-add.yaml` opening `reminderapp://` is not possible for Siri; instead run the existing new-reminder and notes flows only.
- [ ] `npx tsc --noEmit && npx expo lint && npx jest` pass.
- [ ] Open the PR.
