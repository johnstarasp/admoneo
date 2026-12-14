# Siri actions and Android icon shortcuts — design

Approved by the owner on 2026-12-14 ("yes go with the app opening, and the android shortcuts").

## Why
Let people add and check reminders without opening the app and typing: by voice with Siri, and from the
Shortcuts app, Spotlight and the Action button on iPhone. On Android, Google Assistant has been replaced by
Gemini (Sept 2026), App Actions are being retired and AppFunctions is still a closed preview, so Android gets
long-press icon shortcuts now and voice later.

## What the user can do

### iPhone (App Shortcuts, iOS 16.4+)
| Action | Example phrase (English) | Opens the app? |
|---|---|---|
| Add reminder | "Add a reminder in Admoneo" → Siri: "What should I remind you?" → "Call mom tomorrow at 6" | Yes |
| What's next | "What's next in Admoneo?" → "Call Mom at 6:00 PM. 3 left today." | No |
| Mark next done | "Mark my next Admoneo reminder done" → "Done: Call Mom." | No |
| New note | "New note in Admoneo" | Yes |
| Open notes | "Show my notes in Admoneo" | Yes |

- **Add reminder:** the spoken text goes through the app's own quick-add parser (`src/domain/quick-parse`).
  - If a date or time is understood, the reminder is saved at once with the user's default alert, the app
    shows Home with a short confirmation ("Saved: Call mom · Tomorrow 6:00 PM") and schedules it as usual.
  - If no time is understood, the New reminder sheet opens with the text filled in, so the user picks a time.
- **What's next / Done** read the widget's stored timeline in the App Group (no JS needed):
  - What's next speaks the first open reminder of the current entry, leaving out ones marked done, plus
    "N left today", or "All clear" / the first reminder after today.
  - Done follows the widget's rules: only for reminders that alert with a notification and have no
    countdown running (`doneable`). It reuses the widget's native path (cancel the notification, mark done
    in the timeline, queue it in `WidgetDoneQueue` for the app). For a reminder it can't complete, Siri says
    so and offers to open it.
- **Languages:** Siri does not speak Greek, so voice phrases are English. Action titles and the spoken
  answers follow the app's language (Greek titles appear in Shortcuts and Spotlight). The spoken strings
  travel in the widget props, translated by the app like the rest of them.

### Android (static app shortcuts)
Long-press the app icon: **New reminder** and **New note** (English and Greek labels), each opening the matching
screen through the app's existing links. They can also be pinned to the home screen.

## Approaches considered
- **A. Siri opens the app for anything that saves (chosen).** Reuses the JS parser, alarm scheduling and sync.
- **B. Save silently in Swift.** Would duplicate the parser and scheduling natively (about 3× the work) and
  risk a reminder without its alarm. Rejected.
- **Library:** our own small Swift intents in the app target, compiled in by a config plugin (as
  `with-widget-done.js` does for the widget). Not `expo-app-intents`: it is alpha with frequent breaking changes.
- **Android voice:** deferred until AppFunctions is generally available.

## How (decided)
- Swift `AppIntent`s plus one `AppShortcutsProvider` in the **main app target** (Apple reads the provider
  from the app binary at build time; a pod's static library is not scanned). Added by a config plugin, never by
  editing `ios/`.
- Intents that open the app (`openAppWhenRun`) store a pending request in the App Group; a small native
  module exposes it to JS, which handles it on launch / return to the foreground (same pattern as the widget
  Done queue) and routes with Expo Router.
- Android: a config plugin writes `res/xml/shortcuts.xml`, the `android.app.shortcuts` meta-data on the main
  activity and the label strings (values / values-el). Targets are the app's `reminderapp://` links.

## Non-goals
- Saving reminders without opening the app; Greek voice phrases; Google Assistant or Gemini voice;
  Apple Intelligence schemas; Spotlight indexing of individual reminders or notes.

## Left to the builder
- Exact phrase wording (Apple allows up to 10 shortcuts, each phrase must contain the app name), the
  confirmation toast's look (use the app's existing toast or banner if there is one, else a small one in the
  app's style, no native prompts), and test split per the component rules.
