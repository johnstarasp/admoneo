# Notes backup and sync: Design

Plan 10 of the notes work (see `2026-12-09-notes-and-tabs-design.md` §8.3). It follows the Plan 3 sync architecture
(`2026-12-04-plan-3-sign-in-and-sync.md`, `2026-12-03-reminder-app-design.md` §8.4).

## 1. Intent

Today notes and categories never leave the phone, and the store text says so. If you change phones, your notes are lost.
With this change, signing in backs up notes and note categories with the reminders, and keeps them in sync across
devices. The local-first model stays the same: SQLite is the source of truth, and sync runs in the background.

## 2. Goals

1. Notes, note categories and the reminder→note link back up and restore with the account.
2. **No data loss**:
   - Notes made before this version are queued once.
   - An upgrade never skips docs another device already pushed.
   - A rename on the old phone is never overwritten by a fresh install's default categories.
3. **Predictable conflicts.** Reordering never overwrites an edit, and an edit never undoes a reorder.
4. **No cost while typing or scrolling.** Writes are coalesced, and nothing new runs per keystroke or per frame.
5. **A clear backup state in Settings**, in EN and EL.

## 3. Non-goals

- Real-time listeners (snapshot listeners). Pull still runs on launch, on resume, and after a local change.
- Per-item merging of checklists. A note stays one document, as accepted in the notes spec §6.3.
- Deploying the rules. The owner deploys them (see §9).

## 4. Known traps, and how each is handled

| Trap | Handling |
|---|---|
| `renumber` / `moveCategory` bump `updated_at` on every row | Order fields get their own clocks (§5.2). A reorder or renumber bumps only the order clock, never `updated_at`. |
| `sync_outbox` CHECK only allows `reminder`/`occurrence` | Migration v6 rebuilds the table with `note` and `category`, re-creates the triggers, adds note and category triggers, and queues every existing note, category and linked reminder once. |
| Reminder `noteId` is local-only; `toReminderDoc` omits it | The doc carries `noteId`. An explicit remote `null` clears the link, and a missing field (an older app version) keeps the local one (§5.4). |
| NoteService and ReminderService share one connection, and `withTransactionAsync` is not exclusive (expo-sqlite docs: "any query that runs while the transaction is active will be included in the transaction") | One **shared serial write queue** for both services (§5.5). There are no nested transactions, and the global `applying_remote` flag can never leak onto another service's write. |
| `JSON.parse(items_json)` | The repository already guards it. Remote `items` are validated item by item on decode, and a malformed doc is skipped and counted. |

## 5. Design

### 5.1 Firestore layout

`users/{uid}/notes/{id}` and `users/{uid}/noteCategories/{id}` sit next to `reminders` and `occurrences`. Each doc is
written in full with `syncedAt = serverTimestamp()`, as before.

**Note doc (v1):**

```
v, kind, title, body, items[{id,text,done}], categoryId, archived, createdAt, deletedAt,
updatedAt                       // content clock
position, positionUpdatedAt     // My-order clock
pinned, pinnedPosition, pinUpdatedAt   // pin clock
```

**Category doc (v1):**

```
v, name, defaultKey, color, icon, createdAt, deletedAt,
updatedAt                       // content clock
position, positionUpdatedAt
```

A tombstone is pushed **without content**: empty title and body, no items, no category or name. The backup does not
keep the text of a deleted note.

The **reminder doc** gains `noteId: string | null`.

### 5.2 Merge: field groups, each with its own clock

Each row merges per group. In each group the side with the later clock wins. A tie is broken by comparing the group's
serialized values, so two devices always converge on the same result.

| Row | Group | Fields | Clock | Bumped by |
|---|---|---|---|---|
| note | content | kind, title, body, items, categoryId, archived | `updatedAt` | save, setKind, archive, clearCategory, create |
| note | order | position | `positionUpdatedAt` | move (My order), renumber position, create |
| note | pin | pinned, pinnedPosition | `pinUpdatedAt` | pin, archive (which unpins), move/renumber in Pinned, create |
| category | content | name, color, icon (defaultKey travels along) | `updatedAt` | update, create |
| category | order | position | `positionUpdatedAt` | moveCategory, renumber, create |

**Deletion wins.** A tombstone on either side beats a live row, whatever the clocks say. Note and category ids are
never reused, so a delete is final and reaches every device.

After a merge:

- The merged row is written locally when it differs from the local row.
- It is queued for push when it differs from the remote row, which means the local side won at least one group.
- When it equals the remote row, any pending outbox entry is dropped.

### 5.3 Default categories

Defaults are seeded with fixed ids and **clocks of 0**. A new phone's pristine defaults therefore lose to any version
of them in the backup, whether renamed, recoloured, moved or deleted. Migration v6 resets the clocks of defaults that
are still pristine (name NULL, default colour and icon) to 0. A default whose position is still its seed position
also gets an order clock of 0.

### 5.4 The reminder→note link

- The `noteId` field is pushed with every reminder doc.
- On pull:
  - `noteId` absent (a doc from 0.2.0 or older): keep the local link.
  - `null`: clear the local link. This is the explicit remote unlink, and the repository no longer `COALESCE`s.
  - A string that names a note tombstoned on this device: store `null`.
  - A string that names an unknown note: keep it. The note may arrive later, and readers treat a missing note as no link.
- A pulled note tombstone unlinks this device's reminders locally, the same way a local delete does.
- An unlink caused by a note deletion stays **local on every device**: it never bumps the reminder's `updatedAt`, so it
  can't beat a concurrent edit of that reminder made on another device. The next real edit pushes `noteId: null`.

### 5.5 One write queue

A `SerialQueue` (`src/data/db/serial-queue.ts`) is created once per connection and passed to both `ReminderService`
and `NoteService`. Every write, every outbox read or ack, and every remote apply runs through it. NoteService's
remote apply splits a large pull into chunks of 100 docs, each in its own transaction, so a note save waits for at most
one chunk.

### 5.6 Engine and cursors

- Pull order: `noteCategories`, `notes`, `reminders`, `occurrences`. Notes are applied before reminders, so a reminder's
  link is checked against tombstones that are already known.
- `SyncMeta` gains `notesCursor` for the two new collections. An upgraded device that has no `notesCursor` starts it at
  0. Without this, a device that synced reminders after another device had already pushed its notes would never pull
  those notes.
- `enqueueAll` (a new account) and `deleteAll` (account deletion) cover all four collections.
- **Push paging:** the outbox is read page by page by `seq`. Deferred rows (D11) are passed over, so they never block
  the rest of the outbox.
- **On a tie, adopt a missing link:** migration v6 queues linked reminders without changing their clocks. On another
  device the pushed doc ties the local `updatedAt`, so a link this device lacks is adopted on a tie, and nothing is
  queued.
- **Coalescing:** a local change still schedules a push 2 s after the last change. A new **30 s max wait** makes sure a
  long typing session is still backed up while it goes on. Autosave already batches keystrokes, so sync adds no work
  per keystroke.

### 5.7 The open editor

- **A remote edit to the open note:** if the editor has nothing unsaved, the editor takes the new text. If the user has
  unsaved typing, their version is saved and wins (last write wins on the content group).
- **A remote delete of the open note:** the app's own dialog appears: "Deleted on another device", with **Keep a copy**
  (stores the editor's text as a new note) and **Discard**. Typing is never silently dropped.

### 5.8 Settings and text

- **Settings → Account:**
  - When signed in, a line under the status says what is backed up: "Reminders, notes and categories".
  - When signed out, the hint and the sign-out and delete messages mention notes.
- **Home sign-in card:** the body mentions notes.
- **`store/*.md`:** "notes stay on this phone for now" is removed (EN and EL), and the backup lists name notes.
- **`site/privacy` (EN and EL):** notes and categories are added to "What is backed up", and a deleted note's record
  is explained.
- **`site/delete-account`:** the backup now includes notes.
- **`store/privacy-answers.md`:** the backup lists notes. The App Privacy answers don't change ("Other User Content"
  is already Yes).

### 5.9 Rules

The owner-only rules gain the two collections, with shape checks:

- **Note:**
  - `kind` is `text` or `checklist`.
  - `title` ≤ 200 characters, `body` ≤ 300,000 characters.
  - `items` is a list of at most 500 entries.
  - The clocks are ints, and the positions are numbers.
- **Category:** `name` is null or a string of at most 60 characters; `color` and `icon` are strings.
- **Reminder:** `noteId` is optional, and is null or a string of at most 64 characters.

The body limit is generous on purpose. Turning a 500-item checklist into text can reach about 250,000 characters, and a
body the rules refuse would never be backed up. Typing is still capped at 10,000 characters.

## 6. Decisions and trade-offs

| # | Problem | Options | Choice | Cost |
|---|---|---|---|---|
| D1 | Reorders bump every row's `updatedAt` | (a) row LWW; (b) one list-order doc; (c) per-group clocks | (c) | Two extra columns on notes and one on categories. Two concurrent reorders of the same list interleave per row instead of one list winning whole. |
| D2 | Edit vs delete | LWW (like reminders) vs delete wins | Delete wins | An edit made on device B after device A deleted the note is dropped. The open editor offers "Keep a copy" (D9), so typing in progress isn't lost. |
| D3 | Tombstone content in the backup | Keep vs strip | Strip on push | The local tombstone keeps its text until uninstall, as it did before. |
| D4 | Fresh defaults overwrite renamed ones | Seed clock now vs 0 | 0 | A default edited before this version keeps its edit clock, so a pristine default on an old device could, rarely, still lose to it. That direction is the safe one. |
| D5 | Unlink on note delete | Push the unlink (bump `updatedAt`) vs local only | Local only | The remote reminder doc keeps a dangling `noteId` until its next edit. Readers treat it as no link. |
| D6 | Transaction collisions | Exclusive transactions on a second connection vs a shared queue | Shared queue | Note saves wait behind a reminder write or an apply chunk (milliseconds). Exclusive transactions open another connection, and the triggers' global flag would still race. |
| D7 | Cursor on upgrade | One cursor vs a separate notes cursor | Separate cursor | One more field in the stored meta. The first sync after upgrade reads every note doc once. |
| D8 | Push timing while typing | Debounce only vs debounce plus max wait | 2 s debounce, 30 s max wait | Up to one push every 30 s during a long typing session. |
| D9 | Remote changes to the open note | Ignore vs adopt when idle, with a dialog on delete | Adopt when idle, dialog on delete | A small amount of view-model code. While the user is typing, the remote edit loses (LWW). |
| D10 | Checklist conflicts | Per-item merge vs per-note LWW | Per note (unchanged from the notes spec) | Ticks made on two devices at the same moment keep only the later one. |
| D11 | The app may reach users before the rules are deployed. The old push dropped docs the rules refused one by one, so every note would be silently lost from the backup. | (a) keep dropping; (b) fail the whole push; (c) defer per collection | (c): each collection is pushed in its own batches. A batch refused as a whole (every doc, or 3 single-doc probes in a row with none accepted) is **deferred**: it stays in the outbox, the rest of that collection is skipped for this run, the run reports failed (Settings: "Couldn't sync — will retry", with backoff), and the deferral is counted (`sync.docsDeferred`), not reported as a crash. | Up to 4 extra writes per collection per run until the rules land. A batch whose first 3 docs are genuinely malformed is deferred rather than dropped. The previous code also stalled in that case, so nothing new is lost. |
| D12 | Unlinking on a pulled note tombstone | Reuse `clearNoteLink` vs inline SQL | Inline SQL inside the remote apply | `clearNoteLink` resets the global applying flag, which would queue the rest of the apply as local changes (echo). |

## 7. Testing

- **Domain:**
  - note and category doc mapping, decode validation, tombstone stripping
  - group merge: ties, delete wins
- **Data** (better-sqlite3):
  - migration v6 on a v5 DB with data: outbox rebuilt, triggers present, existing rows queued, defaults reset
  - note and category triggers, `applyRemote` for notes, the noteId paths
- **Services:**
  - the shared queue (no interleaving), NoteService clocks (move doesn't bump `updatedAt`), remote apply chunks
  - the engine end to end against `FakeRemoteStore` on two devices: rename versus fresh install, reorder versus edit,
    delete versus edit, upgrade cursor
- **Rules:** emulator tests for both collections and `noteId`.
- **UI:** render tests for the account backup line; view-model tests for adopting remote text and for the
  remote-delete prompt.
- **Maestro:** the notes flows on the SE and the iPhone 17. A real sign-in can't be automated, so the owner checks it
  (see §9).

## 8. Analytics

No new events. `sync_failed` stays, and there are no titles, ids or category names.

## 9. Owner actions

1. **Deploy the rules:** `firebase deploy --only firestore:rules --project reminder-app-is26`. Ship the rules before the
   app version, or together with it: the old rules refuse note docs, and the outbox would drop them as rejected.
2. Do a real sign-in check on two devices (§7).
3. Update the store listing text in App Store Connect (the PR lists the text).
