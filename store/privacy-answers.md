# Privacy answers for the stores

Answers for Apple **App Privacy** (App Store Connect) and Google Play **Data safety** (Play Console),
derived from the published privacy policy. If the policy changes, change these answers with it.

- Privacy policy: https://johnstarasp.github.io/admoneo/privacy/ (Greek: https://johnstarasp.github.io/admoneo/el/privacy/)
- Account deletion: https://johnstarasp.github.io/admoneo/delete-account/ (in the app: Settings → Account → Delete account)
- Contact: see the support URL, https://johnstarasp.github.io/admoneo/

What the answers rest on (from the policy):

- Reminders, history, notes, note categories and settings are stored on the phone. Nothing leaves it unless the user signs in or turns on diagnostics.
- Signing in is optional (Sign in with Apple on iPhone, Google on both). Only while signed in, reminders and their history
  (title, note, schedule, alert type, snooze length, status, snooze counts, timestamps, the note a reminder was made from),
  notes (title, text, checklist items, category, pinned / archived, order, timestamps; a deleted note keeps no text) and
  note categories (name, colour, icon, order, timestamps) are backed up to Cloud Firestore
  (eur3, Europe) under the account's user ID. Firebase Authentication keeps the user ID, provider and, with Google,
  the email, name and profile photo link Google shares. With Sign in with Apple the app asks for neither name nor email.
  The app itself does not store or show the name, email or photo.
- Diagnostics are **off until the user turns them on** (Settings → Privacy). Then Crashlytics sends crash and error reports
  (message text removed) and Google Analytics for Firebase sends app opens, screens and events with categories and counts only,
  each with a random installation / app-instance ID, device model, system and app version; Analytics derives a rough region
  from the connection. No user ID is set on diagnostics, so they are not linked to the account. Titles, notes, search text
  and reminder IDs are never sent.
- No ads, no advertising ID (Android `AD_ID` permission removed), no tracking, no data sold or shared for advertising.
  Google (Firebase) processes data on the developer's behalf as a service provider.
- No location, contacts, calendar, photos, camera or microphone access.

## Apple App Privacy

**Do you or your third-party partners collect data from this app?** Yes.

Used to track you: **No** (for every data type below; no data is used for tracking, and no data broker sharing).

| Category › Data type | Linked to the user | Purposes | When |
| --- | --- | --- | --- |
| Contact Info › Email Address | Yes | App Functionality | Only when signed in with Google (kept by Firebase Authentication) |
| Contact Info › Name | Yes | App Functionality | Only when signed in with Google (kept by Firebase Authentication) |
| Identifiers › User ID | Yes | App Functionality | Only when signed in (Firebase user ID that holds the backup) |
| User Content › Other User Content | Yes | App Functionality | Only when signed in (reminders, notes and their history in the backup) |
| Diagnostics › Crash Data | No | App Functionality, Analytics | Only with diagnostics turned on (opt-in) |
| Diagnostics › Other Diagnostic Data | No | App Functionality, Analytics | Only with diagnostics turned on (device model, system and app version) |
| Usage Data › Product Interaction | No | Analytics | Only with diagnostics turned on (app opens, screens, event counts) |
| Identifiers › Device ID | No | Analytics, App Functionality | Only with diagnostics turned on (random installation / app-instance IDs; not the advertising ID) |
| Location › Coarse Location | No | Analytics | Only with diagnostics turned on (rough region Google derives from the connection) |

Not collected: Health & Fitness, Financial Info, precise Location, Sensitive Info, Contacts, Photos or Videos,
Audio Data, Gameplay Content, Customer Support, Emails or Text Messages, Browsing History, Search History
(history search stays on the phone), Purchases, Advertising Data, Other Data.

## Google Play Data safety

**Does your app collect or share any of the required user data types?** Yes.

**Is all of the user data collected by your app encrypted in transit?** Yes (Firebase uses HTTPS).

**Which of the following methods of account creation does your app support?** OAuth (Sign in with Google). Accounts are optional.

**Do you provide a way for users to request that their data is deleted?** Yes. In the app (Settings → Account → Delete account)
and at https://johnstarasp.github.io/admoneo/delete-account/ (Play's "Delete account URL").

**Shared with third parties:** None. Firebase (Google) is a service provider processing data on the developer's behalf, which
Play does not count as sharing.

**Processed ephemerally:** No, for every type below.

| Data type | Collected | Shared | Required or optional | Purposes |
| --- | --- | --- | --- | --- |
| Personal info › Email address | Yes | No | Optional (only when signed in) | App functionality, Account management |
| Personal info › Name | Yes | No | Optional (only when signed in) | Account management |
| Personal info › User IDs | Yes | No | Optional (only when signed in) | App functionality, Account management |
| App activity › Other user-generated content | Yes | No | Optional (only when signed in; the backup) | App functionality |
| App activity › App interactions | Yes | No | Optional (diagnostics opt-in) | Analytics |
| App info and performance › Crash logs | Yes | No | Optional (diagnostics opt-in) | App functionality, Analytics |
| App info and performance › Diagnostics | Yes | No | Optional (diagnostics opt-in) | App functionality, Analytics |
| Device or other IDs | Yes | No | Optional (diagnostics opt-in; random installation / app-instance IDs, no advertising ID) | Analytics |
| Location › Approximate location | Yes | No | Optional (diagnostics opt-in; rough region derived from the connection) | Analytics |

Not collected: precise location, financial info, health and fitness, messages, photos and videos, audio, files and docs,
calendar, contacts, web browsing, installed apps, other personal info (address, phone number, race, political or
religious beliefs, sexual orientation), in-app search history (it stays on the phone).

**Other Play Console declarations** (App content): Ads: **No ads**. Target audience: general audience, not aimed at children.
Exact alarm (`USE_EXACT_ALARM` / `SCHEDULE_EXACT_ALARM`) and full-screen intent: core functionality is alarms and reminders.
