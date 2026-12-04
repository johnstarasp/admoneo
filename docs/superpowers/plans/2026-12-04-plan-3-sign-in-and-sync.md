# Plan 3: Optional Sign-in, Backup and Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Optional Sign in with Apple / Google backs up the local reminders to Firestore and keeps two signed-in phones converging, with in-app account deletion and a gentle, never-blocking sign-in nudge. The app without an account stays exactly as it is today.

**Architecture:** SQLite stays the source of truth (spec §6.1 B). Every local write to `reminders` / `occurrences` is captured by SQLite triggers into a `sync_outbox` table (schema v4), so no call site has to remember to mark rows dirty. Rows applied from the server are written with an "applying remote" flag that silences the triggers. A `SyncEngine` runs **pull, then push**: pull fetches documents changed since a server-timestamp cursor and merges them last-write-wins by `updatedAt` through `ReminderService` (so alarms are re-planned in the same serial queue); push sends the outbox in batched writes and acknowledges by sequence number. Auth (`@react-native-firebase/auth`) is a thin service over Apple (`expo-apple-authentication`) and Google (`@react-native-google-signin/google-signin`) credentials.

**Tech Stack:** `@react-native-firebase/auth` + `@react-native-firebase/firestore` (same version as the installed `@react-native-firebase/app`, 27.x), `expo-apple-authentication`, `@react-native-google-signin/google-signin`, `expo-crypto` (nonce, already installed), Firestore security rules tested with `@firebase/rules-unit-testing` on the Firestore emulator (firebase-tools 15.37 and Java 17 are installed).

**Spec:** `docs/superpowers/specs/2026-12-03-reminder-app-design.md`: §2 (works offline and without account), §4 (never force or nag sign-in), §5 (Google on iOS needs Apple too; accounts need in-app deletion), §7.3 (sign-in encouragement), §8.2 (data model, mirrored under `users/{uid}/…`), §8.4 (sync), §9 (standards), §11 (Firebase project). Firebase project is the existing `reminder-app-is26` (memory: owner chose to reuse it).

## Global Constraints

- AGENTS.md: read Expo v58 docs before touching Expo APIs (`https://docs.expo.dev/versions/v58.0.0/sdk/apple-authentication/`, Firebase guide `https://docs.expo.dev/guides/using-firebase/`); install with `npx expo install`; never edit `ios/` / `android/`; config via `app.json` + plugins. RNFirebase docs: `https://rnfirebase.io/auth/social-auth`, `https://rnfirebase.io/firestore/usage`. Use the RNFirebase **modular** API (`getAuth`, `getFirestore`, …) like the existing analytics code.
- Sign-in is **optional and never blocking**: no screen, alarm or reminder flow waits on network or auth. Local reads never wait on sync.
- Firestore layout: `users/{uid}/reminders/{id}`, `users/{uid}/occurrences/{id}`. Owner-only read/write in rules; everything else denied.
- Conflict rule: **last-write-wins by `updatedAt`**; deletes are tombstones (`deletedAt`). Local hard pruning of old history (`pruneBefore`) is never pushed.
- Sync is backup/restore + eventual sync; **no** real-time listener, Cloud Functions or push (§8.4). Sync runs: after sign-in, on app start and foreground, and ~2 s after local changes (debounced).
- Sign-in buttons: **Apple shown on iOS only**, Google on both. Apple button uses the system `AppleAuthenticationButton` (App Store guideline); Google button uses our own tokens and the Google "G" mark per Google branding.
- Sign-out **keeps local data** on the device (§7.3, §10). Account deletion deletes the Firestore data, revokes the Apple token (iOS, Apple accounts) and deletes the Firebase user; local reminders stay on the device and keep ringing (designer's call, said in the confirm dialog).
- Telemetry/analytics: counts and enums only. Never uid, email, display name, titles, notes or ids. Crashlytics `setUserId` is **not** used.
- `try/catch` only at I/O boundaries (Firebase, native sign-in, SQLite). Domain code is pure and returns typed results.
- All new UI copy in EN and EL; theme tokens only (no literal colours/sizes); accessibility labels; contrast ≥ 4.5:1 in both palettes × light/dark.
- `npm test`, `npx expo lint`, `npx tsc --noEmit`, `npx expo-doctor` green at each task end; rules tests green in Tasks 2+.

## Owner steps (outside the code; the controller asks before each)

1. Firebase console, project `reminder-app-is26` → Authentication → enable **Google** (gives the Web client id) and **Apple** (iOS bundle `com.johnstarasp.reminderapp`). Apple on a real device needs the paid Apple Developer account; until then Apple sign-in is verified by unit tests and the simulator only shows the button.
2. Firestore database creation (`firebase firestore:databases:create "(default)" --location=eur3 --project reminder-app-is26`) and rules deploy (`firebase deploy --only firestore:rules --project reminder-app-is26`): run by the controller **after the owner says yes**.
3. Android debug SHA-1 registered on the Firebase Android app (`firebase apps:android:sha:create`), then refreshed `google-services.json` / `GoogleService-Info.plist` (`firebase apps:sdkconfig`). Config files stay out of analytics and are already committed per Plan 1b conventions; never commit service-account keys.

## Review Focus

1. **A phone that has never signed in** behaves exactly as before: no network calls, no new prompts except the §7.3 card, outbox growth harmless. Test (Task 5): with no user, `SyncEngine.syncNow()` is a no-op and the remote fake records zero calls.
2. **Sign-in on a phone that already has reminders, into an account that already has other reminders** → union of both, newer edit wins per row, alarms re-planned for pulled reminders, nothing pushed back that the server already has newer. Test (Task 3): two-device convergence test with a seeded remote.
3. **Offline / failing push mid-batch** → nothing lost: outbox rows stay until acknowledged; a row edited again during a push is pushed again. Test (Task 1 seq-ack test, Task 3 failure test).
4. **A malformed or future-version document** in Firestore (missing field, unknown alertMode, bigger schema `v`) → skipped and reported once, never crashes, never overwrites local. Test (Task 1 codec tests).
5. **Delete account, then the user cancels the confirming sign-in** → nothing is deleted (re-authentication happens before any wipe, which also avoids `auth/requires-recent-login`); a failure after the wipe leaves the account signed in and the next sync re-uploads. Test (Task 4).

---

### Task 1: Schema v4 outbox, sync repository and document codecs

**Files:**
- Modify: `src/data/db/migrations.ts` (V4, `LATEST_VERSION = 4`), `src/data/__tests__/repositories.test.ts` (version 4)
- Create: `src/data/sync-repository.ts`, `src/domain/sync-docs.ts`, `src/domain/__tests__/sync-docs.test.ts`, `src/data/__tests__/sync-repository.test.ts`

**Interfaces — Produces:**
- V4 SQL: `sync_outbox(seq INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL CHECK(kind IN ('reminder','occurrence')), id TEXT NOT NULL, UNIQUE(kind,id))`; `sync_flags(id INTEGER PRIMARY KEY CHECK(id=1), applying_remote INTEGER NOT NULL)` seeded with `(1,0)`; `AFTER INSERT` and `AFTER UPDATE` triggers on `reminders` and `occurrences` doing `INSERT OR REPLACE INTO sync_outbox(kind,id) VALUES(…, NEW.id)` `WHEN (SELECT applying_remote FROM sync_flags WHERE id=1) = 0`. `INSERT OR REPLACE` gives a re-edited row a new `seq`. No DELETE trigger (pruning is local-only).
- `src/domain/sync-docs.ts` (pure):
  - `SYNC_DOC_VERSION = 1`
  - `type ReminderDoc = { v: number; title; note; alertMode; schedule; snoozeMinutes; status; createdAt; updatedAt; deletedAt }` and `type OccurrenceDoc = { v; reminderId; scheduledAt; fireAt; status; snoozeCount; completedAt; updatedAt; deletedAt; plannedTz }` (id is the document id; `syncedAt` is added by the remote store, not here).
  - `toReminderDoc(r: Reminder): ReminderDoc`, `toOccurrenceDoc(o: Occurrence): OccurrenceDoc`
  - `fromReminderDoc(id: string, d: unknown): Reminder | null`, `fromOccurrenceDoc(id: string, d: unknown): Occurrence | null` — null for any missing/ill-typed field, unknown enum, `v > SYNC_DOC_VERSION`, or a schedule that fails the same shape rules as `Recurrence`/`Schedule` in `src/domain/types.ts`.
  - `remoteWins(localUpdatedAt: number | null, remoteUpdatedAt: number): boolean` — true when local is missing or `remoteUpdatedAt > localUpdatedAt` (a tie keeps local).
- `src/data/sync-repository.ts`: `class SyncRepository(db: Db)`:
  - `pendingOutbox(limit: number): Promise<OutboxEntry[]>` where `OutboxEntry = { seq: number; kind: 'reminder' | 'occurrence'; id: string }`, ordered by `seq`.
  - `loadForPush(entries: OutboxEntry[]): Promise<{ reminders: Reminder[]; occurrences: Occurrence[] }>` (rows including tombstones; an entry whose row no longer exists is dropped from the result).
  - `ack(entries: OutboxEntry[]): Promise<void>` — `DELETE … WHERE kind=? AND id=? AND seq<=?` per entry (a row re-queued during the push survives).
  - `enqueueAll(): Promise<number>` — queues every reminder and occurrence row.
  - `applyRemote(changes: { reminders: Reminder[]; occurrences: Occurrence[] }): Promise<{ applied: number }>` — **call inside the caller's transaction**: sets `applying_remote=1`, for each row loads the local `updated_at`, upserts it when `remoteWins`, and deletes its outbox entry whenever `remote.updatedAt >= local.updatedAt`; sets `applying_remote=0` in a `finally`.
  - `outboxSize(): Promise<number>`.

- [ ] **Step 1: Failing tests.** `sync-docs.test.ts`: round-trip `fromReminderDoc(r.id, toReminderDoc(r))` equals `r` for a once and each repeat kind; `fromReminderDoc` returns null for `{...doc, alertMode:'loud'}`, a missing `title`, `v: 2`, `schedule: {type:'repeat', rule:{kind:'weekly', days:[], time:{hour:9,minute:0}}, startsAt:0}`, `title` longer than 200 chars, `note` longer than 1000 chars (the editor's limits); `remoteWins(null, 1)` true, `remoteWins(5,5)` false, `remoteWins(5,6)` true. `sync-repository.test.ts` (node-db + `migrate`): a `ReminderRepository.upsert` queues `{kind:'reminder'}`; a second upsert of the same row gives a larger seq and one entry; `ack` of the old seq after a re-edit keeps the entry; `applyRemote` with a newer remote row writes it and leaves the outbox empty; with an older remote row keeps local and keeps its outbox entry; with an equal `updatedAt` keeps local and drops the entry; rows written by `applyRemote` are not queued; `applying_remote` is back to 0 after an `applyRemote` that throws; migrate from v3 keeps data and sets `user_version` 4.
- [ ] **Step 2:** Run `npx jest src/domain/__tests__/sync-docs.test.ts src/data/__tests__/sync-repository.test.ts` — FAIL (modules missing).
- [ ] **Step 3:** Implement V4, `sync-docs.ts`, `sync-repository.ts` per Interfaces.
- [ ] **Step 4:** `npx jest` (whole suite; repositories test now expects version 4) — PASS. `npx tsc --noEmit`, `npx expo lint` clean.
- [ ] **Step 5:** Commit `feat(sync): schema v4 outbox, sync repository, document codecs`.

### Task 2: Firestore remote store and security rules

**Files:**
- Install: `npx expo install @react-native-firebase/auth @react-native-firebase/firestore` (pin to the installed `@react-native-firebase/app` major; add both to `app.json` plugins only if their docs require a plugin for v27).
- Create: `src/services/sync/remote-store.ts`, `src/services/sync/firestore-remote-store.ts`, `src/services/sync/__tests__/firestore-remote-store.test.ts`, `firestore.rules`, `firestore.indexes.json`, modify `firebase.json` (add `"firestore": {"rules": "firestore.rules", "indexes": "firestore.indexes.json"}`, `"emulators": {"firestore": {"port": 8080}}`), `.firebaserc` (`{"projects":{"default":"reminder-app-is26"}}`), `rules-tests/firestore.rules.test.ts`, `jest.rules.config.js` (node environment, only `rules-tests/`), package.json script `"test:rules": "firebase emulators:exec --only firestore --project demo-reminderapp \"jest -c jest.rules.config.js\""`; dev deps `@firebase/rules-unit-testing`, `firebase` (web SDK, tests only).
- Modify: `jest.setup.ts` (mocks for `@react-native-firebase/auth` and `@react-native-firebase/firestore`), main `jest.config.js` `testPathIgnorePatterns` add `/rules-tests/`.

**Interfaces — Produces:**
- `src/services/sync/remote-store.ts`:
  ```ts
  export type RemoteChanges = { reminders: Reminder[]; occurrences: Occurrence[] };
  export type PullResult = RemoteChanges & { cursor: number; skipped: number };
  export interface RemoteStore {
    /** Docs with syncedAt > since - PULL_OVERLAP_MS, all pages; cursor = max syncedAt seen (ms) or `since` if none. */
    pull(uid: string, since: number): Promise<PullResult>;
    /** Writes the rows (≤ PUSH_BATCH_SIZE docs per batch) with syncedAt = serverTimestamp(); resolves when acknowledged. */
    push(uid: string, changes: RemoteChanges): Promise<void>;
    /** Deletes every doc under users/{uid}. */
    deleteAll(uid: string): Promise<void>;
  }
  export const PUSH_BATCH_SIZE = 400;
  export const PULL_PAGE_SIZE = 500;
  export const PULL_OVERLAP_MS = 60_000;
  export const REMOTE_TIMEOUT_MS = 20_000;
  ```
- `createFirestoreRemoteStore(): RemoteStore` — modular RNFirebase API; Firestore local persistence **off** (`initializeFirestore`/settings `persistence: false`), since SQLite is the cache; each call rejects after `REMOTE_TIMEOUT_MS`; a doc that `from*Doc` rejects counts in `skipped` (never thrown). Queries `where('syncedAt','>', Timestamp.fromMillis(since - PULL_OVERLAP_MS)).orderBy('syncedAt').limit(PULL_PAGE_SIZE)` paged with `startAfter`.
- `firestore.rules`: `match /users/{uid}/{coll}/{id}` with `coll in ['reminders','occurrences']`: read/write only when `request.auth.uid == uid`; writes must have `updatedAt is int`, `v is int`, `syncedAt == request.time`, reminders `title is string && title.size() <= 200`, `note == null || note.size() <= 1000`, `alertMode in ['alarm','notification','both']`; occurrences `status in ['pending','done','missed','skipped']`. Everything else `allow read, write: if false`.

- [ ] **Step 1: Failing tests.** `firestore-remote-store.test.ts` against the jest mock: `push` of 450 rows commits 2 batches (400 + 50) to `users/u1/reminders|occurrences/{id}` with `syncedAt` = the mock's serverTimestamp sentinel; `pull` maps docs through the codecs, counts one malformed doc in `skipped`, returns the max `syncedAt`, and queries with `since - 60000`; a hanging commit rejects after `REMOTE_TIMEOUT_MS` (fake timers). `rules-tests/firestore.rules.test.ts`: owner can write/read own reminder; other uid denied read and write; unauthenticated denied; `title` of 201 chars denied; `alertMode:'loud'` denied; write without `syncedAt == request.time` denied; any other top-level collection denied.
- [ ] **Step 2:** `npx jest src/services/sync` — FAIL; `npm run test:rules` — FAIL.
- [ ] **Step 3:** Implement the store, rules, configs, mocks.
- [ ] **Step 4:** `npx jest` and `npm run test:rules` — PASS. `npx expo-doctor` 20/20. `npx expo prebuild --clean --no-install` succeeds for both platforms (then delete nothing by hand: the folders are git-ignored).
- [ ] **Step 5:** Commit `feat(sync): Firestore remote store and owner-only security rules`.

### Task 3: SyncEngine (pull-then-push, LWW through ReminderService)

**Files:**
- Modify: `src/services/reminder-service.ts` (+ test)
- Create: `src/services/sync/sync-engine.ts`, `src/services/sync/sync-status.ts`, `src/services/sync/__tests__/sync-engine.test.ts`, `test/support/fake-remote-store.ts`

**Interfaces:**
- Consumes: `SyncRepository` (Task 1), `RemoteStore` and constants (Task 2).
- Produces:
  - `ReminderService.applyRemote(changes: RemoteChanges): Promise<number>` — serial; `mutate(now, () => syncRepo.applyRemote(changes))`, then reconciles each touched **active** reminder with `persistReconciled` inside the same transaction **with triggers silenced only for the `applyRemote` part** (reconcile output is a local change and is queued normally), reschedules alerts, notifies listeners. Returns the applied count. `ReminderServiceDeps` gains nothing: the service builds `SyncRepository(db)` like it builds `AppliedActionRepository`.
  - `sync-status.ts`: `type SyncState = { phase: 'off' | 'idle' | 'syncing' | 'error'; lastSyncAt: number | null }`; `getSyncState()`, `useSyncState()` (useSyncExternalStore), `setSyncState(patch)`. `lastSyncAt` persisted in kv-store key `sync.v1` together with `{ uid: string | null, cursor: number }`; `loadSyncMeta()/saveSyncMeta()` there too.
  - `class SyncEngine({ service, repo: SyncRepository, remote: RemoteStore, clock, currentUid: () => string | null })`:
    - `syncNow(): Promise<'ok' | 'skipped' | 'failed'>` — single flight (a call during a run sets a "run again" flag and resolves with the running promise). No uid → `'skipped'`, no remote calls. Else: if stored `uid !== currentUid` → `repo.enqueueAll()`, cursor 0, store uid. Then `pull(uid, cursor)` → `service.applyRemote` → save cursor; then loop `pendingOutbox(PUSH_BATCH_SIZE)` → `loadForPush` → `remote.push` → `repo.ack` until empty. Sets status `syncing` → `idle` with `lastSyncAt = clock()`, or `error` on failure (reported via `telemetry.captureException(e, { op: 'sync' })` and `analytics.event('sync_failed')` — the event is added to `EventParams` in Task 4; until then the engine takes an `onFailed` callback defaulting to a no-op, wired in Task 5).
    - `schedulePush(): void` — debounced 2000 ms `syncNow()`.
    - `reset(): void` — clears uid/cursor (sign-out, deletion), status `off`. Outbox kept.
    - Failure backoff: after a failed run, `schedulePush` waits `min(2000 * 2^failures, 300_000)` ms.
- [ ] **Step 1: Failing tests** (node-db + real `ReminderService` with a recording scheduler + `FakeRemoteStore` holding docs per uid in memory and supporting `failNextPush()`):
  - no uid → `'skipped'`, fake saw no calls.
  - first sync for a uid with 2 local reminders → both pushed with their occurrences; outbox empty after.
  - **two-device convergence:** devices A and B (two dbs, one fake remote): A creates, syncs; B syncs → B has the reminder and B's scheduler received its alert; B edits title (later `updatedAt`), syncs; A syncs → A has B's title; A edits note *before* pulling but with an older `updatedAt` than B's edit → after sync A shows B's version and the remote still has B's version.
  - delete on A (tombstone) reaches B; B's alert for it is cancelled.
  - `failNextPush()` → `'failed'`, outbox unchanged, next `syncNow()` pushes it, status `idle`.
  - a row edited while its push is in flight is pushed again by the following run.
  - concurrent `syncNow()` calls run the pipeline at most twice.
  - a malformed remote doc → `skipped: 1`, local row untouched, sync still `'ok'`.
- [ ] **Step 2:** `npx jest src/services/sync src/services/__tests__/reminder-service.test.ts` — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Whole suite PASS; tsc, lint clean.
- [ ] **Step 5:** Commit `feat(sync): pull-then-push sync engine with last-write-wins`.

### Task 4: Auth service (Apple, Google, sign-out, account deletion)

**Files:**
- Install: `npx expo install expo-apple-authentication @react-native-google-signin/google-signin`
- Modify: `app.json` (`ios.usesAppleSignIn: true`; plugins `expo-apple-authentication`, `["@react-native-google-signin/google-signin", { "iosUrlScheme": "<REVERSED_CLIENT_ID from GoogleService-Info.plist>" }]`), `src/__tests__/app-config.test.ts` (asserts both), `src/services/analytics.ts` (events), `jest.setup.ts` (mocks).
- Create: `src/services/auth/auth-service.ts`, `src/services/auth/__tests__/auth-service.test.ts`, `src/config.ts` gains `GOOGLE_WEB_CLIENT_ID` (public OAuth client id from the Firebase console; not a secret).

**Interfaces:**
- Produces:
  ```ts
  export type AuthProvider = 'apple' | 'google';
  export type AccountUser = { provider: AuthProvider }; // nothing personal is kept in app state
  export type SignInResult = 'signedIn' | 'cancelled' | 'failed';
  export type DeleteResult = 'deleted' | 'cancelled' | 'failed';
  export interface AuthService {
    current(): AccountUser | null;
    uid(): string | null;                       // for SyncEngine only; never logged
    subscribe(l: () => void): () => void;       // auth state changes
    isAppleAvailable(): Promise<boolean>;       // iOS 13+ and AppleAuthentication.isAvailableAsync()
    signIn(provider: AuthProvider): Promise<SignInResult>;
    signOut(): Promise<void>;
    deleteAccount(remote: RemoteStore): Promise<DeleteResult>;
  }
  export function createAuthService(): AuthService;
  export function useAccount(auth: AuthService): AccountUser | null;
  ```
  - Apple: random nonce (`expo-crypto` `randomUUID`), SHA-256 hashed nonce to Apple, raw nonce + `identityToken` to `AppleAuthProvider.credential`. User cancel (`ERR_REQUEST_CANCELED`) → `'cancelled'`.
  - Google: `GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID })`, `hasPlayServices` on Android, `signIn()`; a cancelled response → `'cancelled'`; `idToken` → `GoogleAuthProvider.credential`.
  - `signOut`: Firebase sign-out + `GoogleSignin.signOut()` when provider is google. Never touches SQLite.
  - `deleteAccount(remote)`: **first** re-authenticate with the same provider (fresh Apple/Google credential → `reauthenticateWithCredential`; Apple's response also gives the `authorizationCode`). A cancel here → `'cancelled'`, nothing touched. Then `remote.deleteAll(uid)` → (Apple) `revokeToken(authorizationCode)` → `user.delete()` → `'deleted'`. Any failure after re-auth → `'failed'`, user stays signed in; the caller (Task 6) then calls `SyncEngine.reset()` + `syncNow()` so a partly wiped backup is re-uploaded (a uid reset re-queues everything).
  - Analytics (consent-gated, add to `EventParams`): `sign_in: { provider: AuthProvider; result: SignInResult }`, `sign_out: undefined`, `account_deleted: { result: DeleteResult }`, `sync_failed: undefined` (no counts of rows).
- [ ] **Step 1: Failing tests** with mocked native modules: Apple success passes the hashed nonce to Apple and the raw nonce to Firebase; Apple cancel → `'cancelled'`, no Firebase call; Google success on Android calls `hasPlayServices` first; Google cancel → `'cancelled'`; `deleteAccount` order is reauth → deleteAll → revoke (Apple only) → delete; reauth cancel → `'cancelled'` and `deleteAll` never called; `user.delete` rejecting → `'failed'` and still signed in; analytics params contain only the enums above (use `test/support/analytics-guard.ts`); app-config test sees `usesAppleSignIn` and the google-signin plugin.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** suite, tsc, lint, expo-doctor PASS; `npx expo prebuild --clean --no-install` succeeds.
- [ ] **Step 5:** Commit `feat(auth): Apple and Google sign-in, sign-out, account deletion`.

### Task 5: Wiring sync and auth into the app lifecycle

**Files:** `src/services/app-services.tsx` (+ test), `src/services/sync/sync-lifecycle.ts` (+ test).

**Interfaces:**
- Consumes: `SyncEngine` (Task 3), `AuthService` (Task 4), `subscribe` from `src/data/changes.ts`.
- Produces: `Services` gains `auth: AuthService` and `sync: SyncEngine`. `startSyncLifecycle({ engine, auth, appState }): () => void`:
  - auth becomes signed-in → `syncNow()`; signed-out → `reset()`;
  - app start (after the existing drain + refresh) and every background→active → `syncNow()` when signed in;
  - `subscribe` (local data changed) → `schedulePush()` when signed in;
  - all failures already reported by the engine; nothing here throws.
- [ ] **Step 1: Failing tests:** signed-out app start makes no remote call; signing in triggers one sync; a local change triggers exactly one push after 2 s (fake timers) for three quick changes; foreground triggers a sync; sign-out resets and stops further pushes; unsubscribe removes every listener.
- [ ] **Step 2–4:** FAIL → implement → suite/tsc/lint PASS.
- [ ] **Step 5:** Commit `feat(sync): run sync on sign-in, foreground and local changes`.

### Task 6: Account UI — Settings section and Home sign-in nudge (§7.3)

**Files:**
- Create: `src/domain/sign-in-nudge.ts` (+ test), `src/features/settings/components/AccountSection.tsx`, `src/features/home/components/SignInCard.tsx`, `src/components/GoogleSignInButton.tsx`.
- Modify: `src/data/settings.ts` (+ test) — `signInNudge: { dismissCount: number; lastDismissedAt: number | null }` default `{0, null}`; `src/features/settings/use-settings-view-model.ts`, `SettingsScreen.tsx`, `src/features/home/use-home-view-model.ts`, `HomeScreen.tsx`, `src/i18n/locales/{en,el}` (+ tests), contrast test if new colour pairs.

**Interfaces:**
- `shouldShowSignInNudge(input: { signedIn: boolean; remindersCreated: number; dismissCount: number; lastDismissedAt: number | null; now: number }): boolean` — false when signed in, when fewer than 3 reminders were ever created, when `dismissCount >= 3` (first showing + 2 reappearances), or when dismissed less than 7 days ago (`7 * 86_400_000` ms).
- `remindersCreated` = `SELECT COUNT(*) FROM reminders` (tombstones included, so deleting doesn't re-trigger): add `ReminderRepository.countAll(): Promise<number>` and `ReminderService.countCreated()`.
- Home: the consent card wins when both would show; the nudge never covers the next-up card (placed above the list, below the header), and has "Sign in" (opens Settings → Account, scrolled to the section) and a dismiss ✕ (`dismissCount+1`, `lastDismissedAt=now`).
- Settings → **Account** section (top of Settings): signed out: status "Not backed up", Apple button (iOS, `isAppleAvailable`), Google button, one line "Your reminders stay on this phone. Sign in to back them up." Signed in: "Backed up · last sync {relative time}" (or "Syncing…" / "Couldn't sync — will retry"), "Sync now", "Sign out" (confirm: local reminders stay), "Delete account" (destructive confirm: "Deletes your backup and account. Reminders on this phone stay."). No email or name shown (nothing personal kept).
- EN/EL strings for all of the above, including errors "Sign-in didn't work. Try again." and the dialogs.
- [ ] **Step 1: Failing tests:** nudge pure function table (2 created → false; 3 → true; dismissed 6 days ago → false; 7 days → true; dismissCount 3 → false; signed in → false); home VM shows nudge only under those rules and hides it when consent card shows; settings VM exposes status strings per sync state; settings parse keeps a valid `signInNudge` and defaults a malformed one; EN/EL key parity test passes.
- [ ] **Step 2–4:** FAIL → implement → suite/tsc/lint PASS.
- [ ] **Step 5:** Commit `feat(account): Settings account section and Home sign-in card`.

### Task 7: Device smoke and notes

**Files:** `docs/superpowers/notes/sign-in-sync-smoke.md`, Maestro flows under `.maestro/` if the project already keeps them there (follow existing location).

- [ ] **Step 1:** After owner steps 1–3: deploy rules, rebuild dev builds (`npx expo run:ios` on the iPhone SE iOS 26.4 simulator, `npx expo run:android` on the emulator).
- [ ] **Step 2:** Android emulator: Google sign-in with a test Google account (owner signs in on the emulator; the controller never types the owner's credentials) → Settings shows "Backed up"; create a reminder → document appears in Firestore (`firebase firestore:get` or console); edit on iOS simulator signed into the same account → Android shows it after foreground; delete on one → gone on the other and its alarm cancelled.
- [ ] **Step 3:** Offline: airplane mode on, edit, back online → pushed. Sign-out keeps reminders. Delete account → Firestore `users/{uid}` empty, sign-in buttons back, reminders still on the phone and still ringing.
- [ ] **Step 4:** iOS Apple sign-in: verify the button and cancel path on the simulator; mark the real-device Apple sign-in + token revocation check as pending the Apple Developer account in the notes.
- [ ] **Step 5:** Commit `test(sync): device smoke notes and checklist`; open the PR (owner approves the merge).
