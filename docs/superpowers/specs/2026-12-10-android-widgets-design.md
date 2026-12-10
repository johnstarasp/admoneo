# Android home screen widgets

Owner direction: give Android the same at-a-glance value as the iOS widgets (spec
`2026-12-10-widgets-live-activity-design.md`): the next reminder (title and time), how many are left today, a larger
size with the next three, the All clear state, light and dark, EN and EL, and a tap that opens the app. Correctness
beats cleverness: a widget must never show a reminder whose time has passed as "next", even with the app closed.

## 1. What expo-widgets 58 offers on Android (checked against the installed 58.0.32 source and the v58 docs)

| Need | expo-widgets 58.0.32 on Android | Consequence |
|---|---|---|
| Widgets | `enableAndroid: true`, then one Glance `AppWidgetReceiver` per widget; the layout is a `'widget'` function written with `@expo/ui/jetpack-compose` (Box/Column/Row/Text/Image/Button…, 12 modifiers) | A second set of layouts in TSX |
| How it draws | Every draw evaluates the layout in a **Hermes runtime started inside the app process** (`WidgetsJSRuntime`, `R.raw.expo_widgets_bundle`), then converts the tree to Glance | A JS VM is spun up in a broadcast just to draw a few texts |
| Timeline | **None** (`updateTimeline` / `getTimeline` are iOS only). `updateSnapshot(props)` stores props and redraws; `updatePeriodMillis="0"` | Nothing redraws the widget when a reminder's time passes. Must be added natively anyway |
| Tap to open the app / a reminder | **Not possible.** The only click is `Button` → a broadcast to the widget's own receiver, which re-runs the layout and emits `addUserInteractionListener` *only while the app is alive*. No `clickable`, no `openUrl`, no `actionStartActivity` | A required feature (tap to open; each row opens its reminder) cannot be built with it |
| Material You | `environment.materialColors` (dynamic tokens) | Possible |
| Text | Font weight is only normal or bold; no font family | Acceptable |
| First draw before the app ran | `android.initialLayout` via the same layout-registry bundler that fails on iOS in this project (spec of the iOS widgets) | Blank until the app runs |

**Decision:** expo-widgets cannot give a good Android widget here: no tap-to-open and no timed redraw are the two
things this widget needs most, and both need native code either way. So the Android widgets are a small **local Expo
module** (`modules/home-widgets`, like `modules/alarm-kit`) drawing classic `RemoteViews` from XML layouts. iOS is
untouched and keeps expo-widgets; `app.json`'s `"android": null` for the expo-widgets widget stays.

- Options: (a) expo-widgets + rewrite the generated provider through a config plugin to swap Glance actions by
  reflection — brittle (internal Glance classes, plugin mod ordering) and still a Hermes VM per draw; (b) a native
  Glance (Compose) widget in a local module — needs the Compose compiler and Glance sessions (WorkManager) for three
  texts; (c) **RemoteViews XML in a local module** — the platform's own widget API, no extra dependency, no runtime
  at draw time, real `PendingIntent`s, system colours and responsive layouts.
- Chosen: (c). Cost: Android layouts are XML, not TSX, so a layout change is made twice (iOS TSX, Android XML). The
  data, the rules and all strings stay shared in TypeScript.

## 2. What the widgets show

Two widgets in the picker (both resizable, same drawing, they differ in default size), so the list size is
discoverable the way iOS offers Small and Medium:

- **Next reminder** (2×2): bell + "Next up" (accent); the title (2 lines, ellipsized); the time (24 sp, bold,
  accent, tabular digits; a 12-hour "AM"/"PM"/"π.μ." drawn at 55 % so "12:32 AM" fits two cells of a small phone
  instead of being cut to "12:32 …", as seen on the emulator); at the bottom "3 left today". When nothing is left
  today: a check, "All clear" and "Next: Tomorrow 09:00" (or "Nothing left today"); with only overdue ones left: a red
  exclamation mark, "2 left today", "Nothing else coming up today". Exactly the iOS Small rules — the same props
  function builds both.
- **Today** (4×2): a header (bell, "Today", and "3 left today" on the right) over up to three of today's next
  reminders (time in accent, title one line), "+2 more" below. Nothing ahead today: the whole widget is the empty
  state. Every row opens its reminder; the rest of the widget opens Next up (or the app).
  - Problem: iOS Medium puts the big count in a left column. On a small phone (5-column grid) 4 cells are about
    250 dp: with an 84 dp count column the titles were cut after ~9 characters (seen on the emulator).
  - Chosen: header + full-width rows (the Material list-widget pattern). Cost: no big number on Android; the count is
    the header's "3 left today".
- Any widget at least 250 dp wide shows the wide layout, narrower the small one (Android 12+ picks per size by itself
  from both; before 12 the provider picks on resize).
- Default size on small phones: the Pixel launcher honours `targetCellHeight = 2` only if `minResizeHeight` fits two
  rows in **every** grid profile it supports, landscape included; with 110 dp it fell back to 2×3 / 4×3 on the
  small-phone emulator. `minResizeHeight = 80dp` gives 2×2 / 4×2 there while one portrait row (~74 dp) stays out.
  Cost: a launcher that allows a height between 80 and ~110 dp squeezes the small layout (the bottom line goes first).
- Headings in sentence case ("Next up", "Today"), as Material labels are (iOS uses capitals).
- Text: the device's own font (`TextAppearance.DeviceDefault`), sizes in sp with a line limit on every text, so large
  font sizes truncate instead of breaking the layout.
- Tap: `reminderapp://reminder/<id>` (the route notifications open) with an explicit package; the app's launch intent
  when there is no reminder (brought back as the user left it). Rows have a rounded ripple.
  - Found on the emulator: after Android killed the app but kept its task, a row opened the reminder of an *older*
    tap (the task's first intent is replayed and React Native drops the new link). Reminder links therefore use
    `FLAG_ACTIVITY_NEW_TASK | FLAG_ACTIVITY_CLEAR_TASK` (a fresh task); a warm app just navigates.
  - A cold-start link used to land on the reminder with nothing under it (Back left the app). The root stack now has
    `initialRouteName: '(tabs)'` (expo-router `unstable_settings`), so Back goes Home. This also applies to the iOS
    widget's links (not run on iOS here).
- Before the app has run once: the bell, "Admoneo" and "Open the app to see your reminders" in the system language
  (no blank widget, unlike iOS). The picker preview is the real layout with sample texts (`previewLayout`, EN/EL).

### Colour: Material You

- Problem: brand periwinkle (as the app and the iOS widget) or the system's dynamic colours.
- Chosen: **Material You on Android 12+** (`system_accent1/accent2/neutral1/neutral2` tonal palettes from the
  wallpaper: a soft accent-tinted surface, accent for labels/times/icons), the **app palette before Android 12**.
  The overdue red is fixed on both (it carries meaning). The launcher's corner radius
  (`system_app_widget_background_radius`) on 12+.
- Why: a widget lives on the user's home screen next to the clock, weather and Google widgets, which all follow the
  wallpaper; a fixed lavender block clashes with most wallpapers. This is Android's own widget guidance.
- Cost: on Android 12+ the widget is not in brand colours (it takes the wallpaper's). Switching to the app palette is
  a one-file change (`values-v31/colors.xml`, `values-night-v31/colors.xml`).
- Light and dark come from `values-night` resources resolved by the launcher, so a theme switch recolours the widget
  with no redraw from the app.

## 3. Data: the same timeline, as a snapshot

- `src/domain/widget-timeline.ts` gains `planWidgetTimeline(items, now) → { entries, validUntil }`.
  `buildWidgetTimeline` (iOS) returns the same entries. `validUntil` is the first change the plan leaves out (past the
  48 h horizon or after 40 entries): the last entry may name a reminder whose time has gone after it.
- `src/widgets/android-widget-props.ts` (pure) turns the plan into `AndroidWidgetSnapshot`: per entry it calls the
  iOS `nextRemindersProps` and keeps what Android draws (title, time, links, count, empty state). No date logic is
  duplicated: times, "Tomorrow", counts and the overdue rule are all the existing TS code.
- `WidgetSync` writes iOS a timeline and Android a snapshot (`NativeBridge.widgets: 'timeline' | 'snapshot' |
  'none'`), with the same signature check (skips a write when nothing shown changed, kept across launches) and the
  same triggers (data change with an 800 ms debounce, language change, leaving the app, launch). The bridge's
  `supported` became `countdowns` (Live Activities), since Android has widgets but no countdown.
- The snapshot crosses as one JSON string (`HomeWidgets.setSnapshot`, off the JS thread). Native stores it in the
  app's SharedPreferences (`commit`), skips identical ones, keeps the parsed copy in memory and redraws every placed
  widget. Typical size: a few KB.

## 4. Staying right with the app closed

- Problem: Android has no widget timeline; when Next up's time passes nothing redraws the widget.
- Options: (a) `updatePeriodMillis` — at most every 30 min, wakes the phone, and still late; (b) WorkManager
  periodic work — 15 min minimum, inexact, wakes the phone, and still shows a past reminder for up to 15 min;
  (c) hook the reminder's own notification/alarm — only reminders that alert, not midnight or repeats' slots, and
  expo-notifications' receivers are not ours; (d) a time-relative text — does not move "next" to the next one;
  (e) **one alarm at the snapshot's next change**.
- Chosen: (e) plus a draw-time pick. The snapshot holds every moment the widget changes (each reminder's time, each
  repeat's next slot, each midnight). The widget draws the **last entry whose time has come** (read from the clock at
  every draw: add, resize, reboot, alarm), and `WidgetUpdater` sets **one** `AlarmManager` alarm for the next
  entry's time, then the next, and so on.
  - The alarm is **`RTC`, not `RTC_WAKEUP`: it never wakes the phone.** If the phone sleeps through the moment, Android
    delivers it as soon as the phone wakes (screen on), before the home screen can be seen. Zero extra wakeups.
  - Exact (`setExact`) when the app may use exact alarms (it declares `USE_EXACT_ALARM` for its alarms; Android 13+
    grants it at install), else a 1-minute window (Android 12/12L without the grant).
  - No alarm while no widget is placed; the last widget removed cancels it. One alarm at a time (one PendingIntent).
  - Past `validUntil` the widget shows "Admoneo — Open the app to see what's next" instead of a stale reminder.
  - Reboot and app update clear alarms: Android then sends every provider `APPWIDGET_UPDATE`, which draws and
    re-arms. A manual time or time zone change (`TIME_SET`, `TIMEZONE_CHANGED`) redraws and re-arms too.
- Also: a Done or Snooze tapped on a notification while the app is closed runs in the headless notification task
  (Android only); it now writes the widget snapshot once afterwards (`writeWidgetsOnce`), so a snoozed reminder moves
  on the widget at once. With the app running its widget runtime does it.
- Cost / limits:
  - A time zone change while the app is closed redraws at the right moments but the times keep the old zone's text
    until the app runs (the same as iOS: times are formatted by the app).
  - Done / Snooze on the **full-screen alarm** (native `AlarmActionReceiver`, no JS) reaches the widget when the app
    next runs. That reminder's time has already passed, so the widget never shows it as next; until then "left today"
    can be one off and a snoozed alarm's new time is not listed.
  - Between the moment the phone wakes and the alarm's delivery (milliseconds), the previous draw may be visible.

## 5. Lock Screen countdown on Android (optional) — follow-up

- Problem: an Android equivalent of the iOS Live Activity: an ongoing notification with a chronometer counting down
  (`setUsesChronometer(true)` + `setChronometerCountDown(true)`, `setWhen(fireAt)`, `setTimeoutAfter`).
- Not done in this change. The native part is small (a silent channel and a notification in `modules/home-widgets`,
  the bridge's `startCountdown/endCountdown/runningCountdownIds` over `getActiveNotifications`), and the rules in
  `domain/live-activity.ts` would apply unchanged. What makes it not "cheap and clean": all the UI copy is iPhone
  copy ("Lock Screen countdown", "Live Activities may be turned off… iPhone's Settings"), the Settings row and the
  detail screen's action need Android wording and a notification-permission path, and the countdown notification
  would sit next to the reminder's own notification at its time. Worth its own small spec.

## 6. Privacy, analytics, performance

- No analytics added. Titles stay on the device (app SharedPreferences, read only by the app's own process).
- Draw cost: parse once per snapshot, then a few `RemoteViews` calls; no JS runtime, no WorkManager, no service.
- Wakeups: none from the widgets (non-waking alarm, `updatePeriodMillis = 0`).

## 7. Decisions the owner may want to change

1. Native RemoteViews module instead of expo-widgets on Android (section 1).
2. Material You on Android 12+, app palette before (section 2).
3. Two picker entries (Next reminder 2×2, Today 4×2), both resizable, instead of one; Today as header + list.
4. Non-waking exact alarm at each change; "open the app" past the 48 h / 40-entry plan.
5. The countdown notification left as a follow-up (section 5).
