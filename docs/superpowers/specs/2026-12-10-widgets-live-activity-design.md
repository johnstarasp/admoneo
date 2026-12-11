# Widgets and Lock Screen countdown (0.3.0)

Owner direction: "go with widgets and live activity". iOS first. Built with `expo-widgets` 58.0.x (SDK 58), no
hand-written native code: everything native comes from the `expo-widgets` config plugin and `npx expo prebuild`.

## 1. What expo-widgets can and cannot do (checked against the installed 58.0.32 source, not memory)

| Need | expo-widgets 58 | Consequence |
|---|---|---|
| Home / Lock Screen widgets | Yes: `createWidget(name, layout)`; families `systemSmall`, `systemMedium`, `accessoryCircular`, `accessoryRectangular`, `accessoryInline` set per widget in `app.json` | One widget kind, "Admoneo", with five sizes; the layout switches on `environment.widgetFamily` |
| Timeline | Yes: `updateTimeline([{date, props}])` stores entries in the App Group (`UserDefaults`) and reloads that kind once; policy `.atEnd` | The app writes one entry per moment the widget must change (each reminder time, midnight); no app run needed between them |
| Shared data | The timeline entry props *are* the shared data (App Group `group.com.johnstarasp.reminderapp`, plugin default) | No separate snapshot file |
| Layout code | A function with the `'widget'` directive is turned into a string by `babel-preset-expo` and evaluated in a JavaScriptCore runtime inside the extension. Only `@expo/ui/swift-ui` components/modifiers; **nothing from outside the function** (no imports, no module constants, no hooks) | Colours and every visible string are passed in as props; constants still live in `src/widgets/constants.ts` (owner rule) and reach the widget through props |
| First render before the app ever ran | Only with `ios.initialLayout` (bundled at build time) — otherwise an empty widget | **Used** (follow-up 3, §7): `initialLayout` points at `src/widgets/initial-layout.ts`; expo-widgets is patched (patch-package) so its build step works. The gallery preview and a widget added before the first launch show All clear, in the iPhone's language |
| Deep links | `widgetURL` modifier (one per view tree) and `Link` | Whole widget opens the next reminder (or Home); each Medium row is a `Link` to its reminder (`reminderapp://reminder/<id>`, the route notifications already use) |
| Interactive "Done" button (iOS 17+) | A `Button` runs expo-widgets' own App Intent in the **widget extension**: it applies the layout's `onPress` (new props for that entry) and posts `onExpoWidgetsUserInteraction` in that process. No custom intent per button, no way to reach the app's SQLite | **Built for notification reminders** (follow-up 5, §7.5): native code in the extension observes that post, cancels the notification, hides the reminder in every timeline entry and queues it in the App Group; the app applies it at its next launch/foreground. The extension cannot reach the app's alarms or Live Activities, so Alarm/Both reminders and the one counting down get no Done on the widget |
| Custom fonts (Manrope) in the extension | Not supported by the plugin: `expo-font` adds fonts to the app target only; the widget target is regenerated on each prebuild | **Manrope** (follow-up 4, §7) through `plugins/with-widget-fonts.js`; times and counts stay SF Rounded with monospaced digits |
| Live Activity | Yes: `createLiveActivity(name, layout)` with `banner`, `compactLeading/Trailing`, `minimal`, `expanded*`; `start(props, url, staleDate)`, `getInstances()`, `update`, `end(dismissalPolicy)`; `environment.isStale` | Built as specified |
| Live Activity without push | Plugin sets `NSSupportsLiveActivities = true`; `enablePushNotifications` defaults to false | No push entitlement, no server |
| Live countdown without updates | `@expo/ui` `Text` `timerInterval` (SwiftUI `Text(timerInterval:countsDown:)`) | Counts down on its own, stops at 0:00 |
| Ending without the app | Not possible without push (APNs `end` event) or native code. `end(after(date))` would keep it on the Lock Screen but removes it from the Dynamic Island at once. The system ends an activity after 8 h at most | Ended at 0:00 whenever the app runs then: a timer while the app is open, any notification shown in the app, and at once on launch / resume / Done or Snooze from the notification if past its time. In the background the activity stays until the app runs; `staleDate` = reminder time asks iOS to redraw it as "It's time" |
| Starting from the background | ActivityKit refuses `Activity.request` once the app is in the background (no push-to-start without push) | The automatic start runs when the app turns **inactive** (the moment you swipe home, lock the phone or open the app switcher), and again on `background` in case `inactive` was skipped; a refused start is ignored |
| Props with `null` | Native takes props as `[String: Any]`; a `null` value throws ("Exception in HostFunction"). Found on the simulator: a module-level `createWidget` with a null prop crashed the app at launch (module-load errors are fatal in release) | Props never hold `null` (absent = missing key; unit-tested); registration is a function called lazily from caught paths, never at module load |
| Live Activity colour scheme | `environment.colorScheme` is read from the widget configuration, not the view, so it is always `light` (verified: a dark-mode Lock Screen still got the light colours) | The banner keeps the **system** background (adapts by itself), system primary/secondary text and one accent (brand violet `#9572CC`) readable on both; the Dynamic Island always uses the dark palette |
| `areActivitiesEnabled` | Not exposed; `start` throws when Live Activities are off | We try and ignore the failure; the Settings switch is still shown (we cannot read the system setting) |
| Android | Widgets: Jetpack Compose layouts, a different component set, no timelines (so no "move to next reminder" without the app). Live Activities: iOS only | **iOS only** here. Android widgets: see `2026-12-10-android-widgets-design.md` (a native RemoteViews module; expo-widgets' Android side has no tap-to-open and no timed redraw) |

## 2. Widgets

One widget kind `NextReminders` ("Admoneo" / "Next reminders"), five families. All strings come from the app in its
current language (EN/EL, `i18n/locales/*.json`), times formatted with the app's own `formatTime` (12/24 h as the app).

- **Small**: overline "Next up" (tint); the title (2 lines max, tail-truncated); the time (rounded, bold, tint);
  at the bottom "3 left today". When nothing is left today: a tint check mark, "All clear", and "Next: Tomorrow ·
  09:00" when a later reminder exists (else "Nothing left today").
- **Medium**: a left column with the big count and "left today"; a right column with up to 3 of today's upcoming
  reminders (time in tint, title one line); "+2 more" when there are more. Each row opens its reminder. Empty: the
  same All clear state.
- **Lock Screen rectangular**: bell + time, then the title (2 lines). Empty: "All clear" + next.
- **Lock Screen circular**: the count left today with "today" under it; a check mark when 0.
- **Lock Screen inline**: "09:00 · Call mom" / "All clear".
- Light and dark from `environment.colorScheme`; background = the app's `background` surface, tint = the app tint.
  Lock Screen families draw no background (system vibrant style).

"Left today" uses the same rule as Home (`openTodayCount`: overdue + still to come today, done never counts).
"Upcoming" = Home's Next up plus later-today rows, never overdue ones.

### Data and timeline

- `src/domain/widget-timeline.ts` (pure): for a given `now`, walks forward through the moments where the widget
  must change — each pending reminder time, each repeat's next slot, each local midnight — up to 48 h or 40 entries.
  At each moment it projects what the database will look like then by running the **existing** domain rules
  (`reconcileReminder` for repeats, then `buildHome` + `openTodayCount`), so the widget and Home never disagree and
  no date logic is duplicated. Consecutive equal states are merged.
- `src/features/widgets/widget-props.ts` (pure): turns each state into the widget's props (strings, colours, URLs).
- `src/services/widgets/widget-sync.ts`: loads Home items, builds the timeline, and writes it **only when it
  differs** from the last one written (signature of entry times + props, kept in memory and in the kv store so a
  launch with nothing new reloads nothing). Triggers: data changed (`subscribe` from `data/changes`), language
  changed, app goes inactive/background (flush now) and launch (after the first refresh, off the critical path).
  Changes are coalesced with an 800 ms debounce, so a burst (sync pull, several edits) writes once.
- Measured (Node, jest): building the timeline for 60 reminders (20 daily repeats) took 68 ms before memoising
  each repeat's projection per slot, 7.5 ms after; 8 reminders: 0.65 ms. Props for 40 entries: ~6 ms. All of it runs
  after the debounce, never on the launch path; an unchanged timeline costs no WidgetKit reload.

## 3. Lock Screen countdown (Live Activity)

- Shows the title, a live countdown (`timerInterval`, counts down without updates) and "at 09:30".
  At its time (stale date) it reads "It's time" instead of the timer.
- **Lock Screen / banner** (all iPhones, the only view on iPhone SE): bell + "REMINDER" overline, the title (2
  lines), and on the right the countdown (rounded, bold, accent, monospaced digits) over "at 09:30", on the system's
  own light/dark notification background. Complete on its own. iOS asks "Allow Live Activities from Admoneo?" under
  the first one (a system prompt we cannot replace).
- **Dynamic Island**: compact leading = bell in tint; compact trailing = countdown; minimal = bell; expanded =
  bell + title / countdown / "at 09:30".
- Tapping opens the reminder (`reminderapp://reminder/<id>`).

### Rules (`src/domain/live-activity.ts`, pure)

- Starts manually from the reminder's detail screen: a new action **"Countdown on Lock Screen"** ("Αντίστροφη
  μέτρηση στην οθόνη κλειδώματος"), shown on iOS when the reminder has a pending occurrence still ahead. While its
  countdown runs the button reads **"Stop countdown"** ("Διακοπή αντίστροφης μέτρησης"). (There is no reminder
  actions *sheet* in the app; the detail screen's action list is the reminder's actions.)
- Starts automatically when the app goes inactive/background, Settings → Reminders → **"Lock Screen countdown"**
  is on (default on), and Home's Next up is due within 60 minutes.
- One at a time: starting replaces the current one. A running manual countdown is never replaced by an automatic
  one; a running automatic one is replaced when a sooner reminder becomes the automatic target.
- Ends (`immediate`) when its occurrence is done, skipped or deleted, the reminder is deleted/stopped, or its time
  has come (0:00) when the app runs. Snoozed: ends, and restarts for the new time when the
  automatic rule applies. Title edited: updated in place. Switching the setting off ends an automatic one.
- The current activity (id, reminder, occurrence, time, origin, title) is kept in the kv store and checked against
  `getInstances()` at launch, so a swipe-away by the user or the system's 8 h limit is noticed; strays are ended.
- **Stop countdown** and a swipe-away are dismissals of that moment (`occurrenceId@fireAt`), kept in the kv store:
  it never starts again by itself (leaving the app, resume, launch, sync). A snooze or the next occurrence of a
  repeat is a new moment and starts normally; "Countdown on Lock Screen" starts it again by hand. Past moments are
  dropped, at most 20 kept.

Headings ("NEXT UP", "TODAY", "REMINDER") are uppercased in the app with its own `uppercase` helper: SwiftUI's
`textCase` keeps Greek accents ("ΕΠΌΜΕΝΟ"), which Greek capitals drop ("ΕΠΟΜΕΝΟ").

## 4. Decisions the owner may want to change

1. Done on the widget: notification reminders only, applied to the database at the next app launch/foreground (§7.5). 2. Manrope for words, SF Rounded for times and numbers. 3. iOS only.
4. Manual start lives on the detail screen as an action button (no actions sheet exists for reminders).
5. Auto window 60 min, ended at 0:00, timeline horizon 48 h / 40 entries, debounce 800 ms.
6. Count "left today" = Home's rule (includes overdue). 7. Widget background = the app's lavender/dark surface.
8. A countdown the user swipes away or stops is not restarted automatically for the same occurrence and time.

## 5. Privacy and analytics

Analytics: `live_activity_started { origin: manual|auto }`, `setting_changed { setting: lock_screen_countdown }`,
`reminder_done { source: widget }` (Done on the widget, counted when the app applies it).
No titles or ids. Titles go to the App Group only (on device), same as notifications already show them.

## 6. Signing

The App Group must exist on the developer account for the app id and the new widget extension id
(`com.johnstarasp.reminderapp.ExpoWidgetsTarget`). Xcode automatic signing creates both when "Automatically manage
signing" is on; otherwise add the App Group capability in the portal for both ids.

## 7. Follow-ups (Dec 2026): problems, options, choices and their costs

### 7.1 "in" before the countdown timer
- Problem: "14:17" on its own reads as a clock time.
- Options: (a) a separate "in" Text next to the timer; (b) one Text: "in " concatenated with the timer Text
  (SwiftUI `Text + Text`, which `@expo/ui` builds from nested `Text`s).
- Choice: (b), on the Lock Screen banner and the expanded island, "in"/«σε» (the app's own word, as in `time.inMinutes`)
  in a smaller semibold, secondary colour, on the digits' baseline. Not on the compact island (no room).
- Cost: none seen. (a) leaves a gap, because the timer's view reserves room for its widest value.

### 7.2 Greek widget gallery name and description
- Problem: "Next reminders" was English only.
- Options: (a) a config plugin writing `el.lproj` files into the extension; (b) Expo's `locales` config with an
  `ios["Localizable.strings"]` table — expo-widgets 58 already adds the app's `Localizable.strings` to the extension,
  and its generated `configurationDisplayName("…")` takes a string literal, i.e. a localized key.
- Choice: (b), inline in app.json (not a JSON file path, so the alarm-kit plugin can still merge its Greek AlarmKit
  usage string into `locales.el`). Verified: the built `.appex` has `el.lproj/Localizable.strings`.
- Cost: the strings table is also copied into the app (a few bytes). The keys are app.json's English text: a test
  keeps them in step.

### 7.3 Initial layout
- Root cause: expo-widgets' layout-registry Metro config stubs every bare module name as an empty module. Metro 0.88
  (SDK 58) names its own module system `metro:runtime/polyfills/require`; stubbed, the bundle has no `__d`/`__r`, and
  evaluating it in Node fails the Xcode build with `ReferenceError: __d is not defined`. Still so in expo-widgets 59.0.0.
- Options: (a) wait for upstream (blank widget until first launch); (b) patch-package expo-widgets so `metro:`
  specifiers reach Metro's resolver (6 lines); (c) a project build step replacing expo-widgets' script phase (larger,
  and it would edit generated native config).
- Choice: (b). `patches/expo-widgets+58.0.32.patch`, applied by `postinstall`. `src/widgets/initial-layout.ts` is the
  build-time entry (registers at module load, never imported by the app). The initial All clear strings are looked
  up in the widget's `Localizable.strings` (a markdown-enabled `Text` is a localized key) so the gallery reads in the
  iPhone's language; the app's own props never are (they follow the app's language).
- Cost: a patch to re-check on each expo-widgets upgrade (patch-package fails the install loudly if it no longer
  applies; a test checks it is applied). A checkout must run `npm install`/`npm ci` before building (the release
  script does). Worth reporting upstream.

### 7.4 Manrope in the widgets and the countdown
- `plugins/with-widget-fonts.js` adds the five Manrope files to the extension's Resources (reusing expo-font's file
  references) and lists them under `UIAppFonts` in the extension's Info.plist. Listed before expo-widgets in app.json,
  because Expo runs earlier-listed plugins' mods later (after expo-widgets has created the target); it fails the
  prebuild with that advice otherwise.
- Words use Manrope by PostScript name; times and counts keep SF Rounded with monospaced digits (they change width
  less and match the app's tabular times).
- Cost: Manrope's lines are taller (1.37 em vs ~1.2): the Small title is 15 pt and takes layout priority, so it still
  wraps to two lines on iPhone SE. ~400 KB of fonts in the extension.

### 7.5 Done on the widget (iOS 17+)
- Problem: Done must change the app's real data and silence the reminder, but expo-widgets runs a widget button in
  its own App Intent in the widget extension, and the app's SQLite database is not in the App Group.
- Options:
  1. A Done that only changes the widget's props. Rejected: the reminder would still alert.
  2. Queue in the App Group, applied by the app at its next launch/foreground, the widget showing it done at once,
     plus native code in the extension that silences the reminder **at tap time**.
  3. A fuller native implementation (own App Intent, own widget view, or a `LiveActivityIntent` that runs in the
     app's process). Not possible without replacing expo-widgets' generated widget: its layouts can only render
     expo-widgets' own button intent, which runs in the extension.
  4. A Done that opens the app (deep link). Correct, but leaves the widget.
- What the extension can reach (measured on the iOS 26 simulator, logging from the hook): the app's notifications —
  yes (`UNUserNotificationCenter` removes the app's pending request); the app's AlarmKit alarms — **no** (AlarmKit
  lists 0 alarms in the extension); the app's Live Activities — **no** (ActivityKit lists 0 activities there while the
  countdown shows on the Lock Screen). Both belong to the app's process.
- Choice: 2, offered only where it is correct. A row is `doneable` when the reminder alerts with a notification only
  (not Alarm or Both), no Lock Screen countdown runs for it, and the widget can run buttons (iOS 17+). Others show no
  Done circle: tapping the row opens the reminder in the app, where Done is one tap.
  The button's target is `done:<occurrenceId>`. `modules/alarm-kit/ios/WidgetDone/` (compiled into the app by the
  module's pod and into the extension by `plugins/with-widget-done.js`) observes expo-widgets' interaction post and,
  before the intent returns: removes the pending and delivered notification (id = occurrence id), adds the id to
  `done` in every stored timeline entry, and queues it (App Group, one key per occurrence). The layout leaves out
  `done` ids (Next up moves on, the count drops, spare rows fill in). The app, before any scheduling at launch and on
  every return to the foreground, marks each queued one done exactly once (`widget:<id>:<tap time>` action key) and
  then clears it; the alert plan also leaves out queued ones, so no path reschedules their notification meanwhile;
  timelines written meanwhile carry them in `done`.
- Writes: the widget's props now depend on the running countdown, so the runtime writes once more after the countdown
  starts or ends — only then (WidgetSync skips an unchanged timeline, so no extra WidgetKit reload otherwise).
- Verified on the simulator (iOS 26, iPhone SE): the hook runs in the widget extension; a notification reminder done
  from the widget was never delivered while the control one was; the app showed it done at its next launch; Alarm
  reminders and the one counting down show no Done.
- Costs: no Done for Alarm/Both reminders or the one counting down (the cases the widget cannot silence). The
  database (and other devices through sync) learn of a widget Done only when the app next runs. A repeat's later
  occurrences are untouched (correct). The hook relies on two expo-widgets internals (the notification name and the
  timeline key), pinned by a test against the installed package. Lock Screen sizes have no button (glance only).
- Seen on the simulator: the widget that was tapped can keep its pressed look until its next timeline moment, while
  other instances update at once. Check on a device.
- Android (since #50): the Android snapshot has no Done. Its entries are worked out from the state by
  `androidWidgetSnapshot` (3 rows; the spare rows the iOS widget keeps for its Done count in "+N more"), the same
  rules the iOS layout applies at render time; a test checks both say the same for the same state. `WidgetSync`
  passes the Done extras to the iOS timeline only; `validUntil` and the snapshot write are unchanged.
