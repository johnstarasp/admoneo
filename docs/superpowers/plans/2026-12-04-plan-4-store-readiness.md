# Plan 4: Store Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Everything Admoneo needs for the App Store and Google Play except the developer accounts: a public privacy policy and account-deletion page (EN + EL), EAS build profiles with readable crash reports, store listing texts and privacy answers (EN + EL), and a README that presents the project.

**Architecture:** Static pages in `site/` published by a GitHub Pages Actions workflow once the repo is public; the app links to them from `src/config.ts`. EAS (`eas.json`) builds with remote-managed versions and credentials. Store texts live as plain files under `store/` so they're reviewable in PRs and pasted into the consoles later.

**Tech Stack:** Static HTML/CSS (no framework), GitHub Actions `actions/deploy-pages`, EAS Build (`npx eas-cli@latest`), RNFirebase Crashlytics config plugin.

**Spec:** `docs/superpowers/specs/2026-12-03-reminder-app-design.md` (§5 store facts: privacy policy URL for both stores, in-app account deletion; §8.5 telemetry; §11 accounts/privacy policy on GitHub Pages, EN + EL; §12 EAS profiles, store listing assets).

## Global Constraints

- App name **Admoneo** (Latin *admoneō*, "I remind"). Bundle id / package `com.johnstarasp.reminderapp` (unchanged). Firebase project `reminder-app-is26`, Firestore `eur3`.
- **No personal details anywhere in the repo**: never say who the app was made for; no personal phone numbers or addresses. The only contact is the owner's public contact email, written once in `site/` and `store/` as a single constant per file set (owner confirmed using their Gmail for this).
- Privacy facts must match the code exactly: local SQLite on the device; when signed in, reminders (title, note, schedule, status, snooze counts) stored in Firestore `eur3` under the user's uid; Firebase Auth keeps the account email and provider; Google/Apple sign-in share name/email/photo with the app (the app does not store them); Crashlytics + Analytics only with opt-in consent, counts/enums only, never titles/notes/ids; no ads, no tracking, no data sold; in-app account deletion removes backup + account; local data stays on the device.
- EN + EL for every user-facing page and store text; natural Greek matching the app's tone.
- Follow AGENTS.md: read Expo v58 EAS docs (`https://docs.expo.dev/build/eas-json/`, `https://docs.expo.dev/build-reference/app-versions/`) before writing `eas.json`; run EAS CLI as `npx eas-cli@latest`; never edit `ios/` / `android/`.
- Outward actions (creating the EAS project, cloud builds, enabling Pages, making the repo public, registering SHA-1s) only after the owner says yes.
- `npm test`, `npx expo lint`, `npx tsc --noEmit`, `npx expo-doctor` green at each task end.

## Owner steps (the controller asks before each)
1. Delete old remote branches; GitHub Support purge of old PR refs (in progress); then make the repo public.
2. Optional: rename the GitHub repo to `admoneo` (GitHub redirects the old URL). Decides the Pages URL: `https://johnstarasp.github.io/admoneo/` vs `…/reminderApp/`. The plan uses a single constant so either works.
3. Enable Pages (Settings → Pages → Source: GitHub Actions).
4. `npx eas-cli@latest init` creates the EAS project under the owner's Expo account (`johnstaras-projects`).
5. After EAS generates the Android upload keystore: register its SHA-1 (and later Play App Signing SHA-1) in Firebase.

## Review Focus

1. **Privacy text vs reality**: a statement that contradicts the code (e.g. "no data leaves the device" while sync exists, or claiming no email is stored). Test: Task 1 checklist test asserts each required fact phrase exists in both languages; reviewer compares against `src/services/sync`, `auth-service.ts`, `analytics.ts`, `telemetry.ts`.
2. **Greek page broken or missing a section** present in English. Test: Task 1 parity test (same section ids in EN and EL).
3. **Settings opens a dead link** (placeholder or wrong path). Test: Task 1 config test (URL is https, under the Pages base, ends with `/privacy/`).
4. **A production build uploads no crash symbols** (unreadable stack traces). Task 2 verifies the Crashlytics plugin settings and documents the check on the first EAS build.
5. **Store text over the stores' length limits** (iOS subtitle 30, keywords 100, promo 170; Play short description 80, full 4000; titles 30). Test: Task 3 limits test.

---

### Task 1: Privacy policy and account-deletion pages (EN + EL), Pages workflow, app link

**Files:**
- Create: `site/index.html` (simple landing: name, one-line description, links), `site/privacy/index.html` (EN), `site/el/privacy/index.html` (EL), `site/delete-account/index.html` (EN), `site/el/delete-account/index.html` (EL), `site/style.css`, `.github/workflows/pages.yml`, `src/__tests__/site.test.ts`
- Modify: `src/config.ts` (`SITE_BASE_URL`, `PRIVACY_POLICY_URL = SITE_BASE_URL + 'privacy/'`, `DELETE_ACCOUNT_URL`), `src/features/settings/use-settings-view-model.ts` only if the Greek UI should open `el/privacy/` (yes: pick by current app language), plus its test.

**Interfaces — Produces:** `SITE_BASE_URL = 'https://johnstarasp.github.io/reminderApp/'` (single constant; owner step 2 may change it), `privacyPolicyUrl(lang: 'en' | 'el'): string`, `DELETE_ACCOUNT_URL`.

- Privacy page sections (same `id`s in both languages): `who` (controller + contact email), `data-on-device`, `data-in-cloud` (only when signed in; Firestore eur3; what fields), `sign-in` (Apple/Google; Firebase Auth keeps email + provider; app keeps nothing personal), `diagnostics` (opt-in Crashlytics + Analytics; counts only; can be turned off), `not-collected` (no ads, no tracking, no selling, no location, no contacts), `retention` (history kept 90 days on device and in the backup — `HISTORY_RETENTION_DAYS`; deletion), `deletion` (in-app path; web page; email), `children`, `changes`, `contact`. Effective date 2026-12-04.
- Account-deletion page: steps in the app (Settings → Account → Delete account), what is deleted (backup + account) and what stays (reminders on the phone), and an email request option for users who no longer have the app (Google Play requirement).
- Workflow: on push to `main` touching `site/**`, deploy `site/` with `actions/configure-pages`, `actions/upload-pages-artifact`, `actions/deploy-pages` (permissions `pages: write`, `id-token: write`).

- [ ] **Step 1: Failing tests** `src/__tests__/site.test.ts` (node fs reads): every EN page has an EL twin; same section `id`s per pair; privacy page in both languages contains the facts list (keys mapped to phrases, e.g. "eur3" / "Firestore", "Crashlytics", "never", "Delete account" / "Διαγραφή λογαριασμού"); no `example.invalid`; contact email appears exactly once per page; `privacyPolicyUrl('el')` ends with `el/privacy/`.
- [ ] **Step 2:** `npx jest src/__tests__/site.test.ts` — FAIL.
- [ ] **Step 3:** Write the pages (semantic HTML, light/dark via `prefers-color-scheme`, brand periwinkle from `src/theme/palette.ts` values, readable at 320 px), config, workflow.
- [ ] **Step 4:** Tests, tsc, lint PASS. Open the pages locally (`npx serve site` or `python3 -m http.server -d site`) and screenshot EN + EL at phone width.
- [ ] **Step 5:** Commit `feat(site): privacy policy and account deletion pages (EN/EL)`.

### Task 2: EAS build profiles and crash symbols

**Files:** Create `eas.json`; modify `app.json` (`ios.buildNumber`/`android.versionCode` not set — versions are remote, `"runtimeVersion"` not needed (no EAS Update yet)), `docs/superpowers/notes/release-checklist.md` (new).

- `eas.json`: `cli.appVersionSource: "remote"`; profiles `development` (developmentClient, internal distribution, iOS simulator variant `development-simulator`), `preview` (internal distribution, Android `apk`), `production` (`autoIncrement: true`, Android `app-bundle`); `submit.production` placeholders (no secrets, no ids yet).
- Crash symbols: confirm with RNFirebase docs (`https://rnfirebase.io/crashlytics/android-setup`, iOS dSYM upload build phase added by the config plugin) that iOS dSYMs upload in EAS builds and Android release builds upload mapping only if minification is on (it is off by default in Expo — note it; native stack traces still symbolicate). Write the check into the release checklist.
- Release checklist: owner steps, first EAS build commands, verifying a test crash appears symbolicated, registering the EAS keystore SHA-1 in Firebase, Play declarations (USE_EXACT_ALARM, USE_FULL_SCREEN_INTENT, Data safety), App Store review notes (alarm permission, Sign in with Apple, account deletion location).
- [ ] **Step 1:** Add a test in `src/__tests__/app-config.test.ts`: `eas.json` parses, has the three profiles, production `autoIncrement` true, `appVersionSource` remote.
- [ ] **Step 2–4:** FAIL → implement → `npx eas-cli@latest build --profile production --platform all --dry-run` is NOT available; instead `npx eas-cli@latest config --profile production --platform android --non-interactive` only after owner step 4; until then tests + expo-doctor.
- [ ] **Step 5:** Commit `build(eas): build profiles and release checklist`.

### Task 3: Store listing texts and privacy answers (EN + EL)

**Files:** Create `store/en/app-store.md`, `store/el/app-store.md`, `store/en/google-play.md`, `store/el/google-play.md`, `store/privacy-answers.md` (Apple App Privacy labels + Google Play Data safety answers, derived from the privacy policy), `src/__tests__/store-text.test.ts`.

- App Store: name (≤30) "Admoneo", subtitle (≤30) e.g. "Alarms that remind you" / "Ξυπνητήρια που θυμίζουν", promotional text (≤170), description (≤4000), keywords (≤100, comma-separated, no spaces after commas), support URL (site index), privacy URL.
- Google Play: title (≤30), short description (≤80), full description (≤4000).
- Privacy answers: Apple — Contact Info › Email (linked to user, app functionality, only when signed in), User Content › Other (reminders; linked; app functionality), Diagnostics › Crash data + Product interaction (not linked, analytics/app functionality, opt-in) — no tracking. Play — data collected/shared table, encryption in transit yes, deletion request yes (URL).
- [ ] **Step 1: Failing test** parses each file's fields (front-matter-like `key: value` blocks) and asserts the limits above in both languages; no field empty; both languages have the same keys.
- [ ] **Step 2–4:** FAIL → write texts → PASS; lint/tsc.
- [ ] **Step 5:** Commit `docs(store): listing texts and privacy answers (EN/EL)`.

### Task 4: README for the public repo

**Files:** Modify `README.md` (replace the Expo template); create `docs/screenshots/*.png` (iPhone SE simulator + Android emulator: Home, Add, Alarm ringing, History, Settings/Account; light + one dark; EN, plus one EL), captured with Maestro/simctl/adb using neutral demo reminders.

- Sections: what it is (one paragraph + screenshots), features, tech stack, architecture (MVVM, local-first SQLite source of truth, outbox triggers + Firestore sync with merge rules, native alarm module: AlarmKit on iOS, AlarmManager + full-screen activity on Android), privacy, testing (counts: jest, rules tests, Maestro smoke), running locally (JDK 17, `npx expo run:ios|android`, `npm test`, `npm run test:rules`), project docs (`docs/superpowers/specs`, `plans`), license MIT.
- No personal story; no secrets; no session links.
- [ ] **Step 1:** Capture screenshots with demo data (seed via the app UI on a cleared install; titles like "Water the plants", "Call the dentist", "Take vitamins").
- [ ] **Step 2:** Write README; check all links/paths exist (test: README links to existing files).
- [ ] **Step 3:** Commit `docs: project README with screenshots`.
