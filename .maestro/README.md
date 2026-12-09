# End-to-end flows (Maestro)

Run them against a **release** build installed on a simulator or emulator. Always name the device: without `--device`, Maestro drives whatever Android emulator is running.

| Folder | What it holds | How to run it |
|---|---|---|
| `e2e/` | The pre-release suite: cold launch, add, edit, home actions, detail, history, settings, dark mode + Greek tour, tabs, notes, categories, checklists (12), Home pins (13), note → reminder links (14) | `.maestro/e2e/suite.sh <udid> <label>` (all flows) or `.maestro/e2e/run.sh <udid> <label> <flow.yaml>` (one flow) |
| `e2e/sub/` | Shared steps the flows call (allow prompts, add a reminder, set theme and language, …) | — |
| `scratch/` | Extra checks: calendar reveal, name card, header language | `.maestro/e2e/run.sh <udid> <label> .maestro/scratch/<flow>.yaml` |
| `perf/` | Seeding and navigation-timing flows used for speed measurements; Notes: `seed-notes.py` (writes notes straight into the app's database; every third one a checklist of 3–10 items, the first 10 pinned), `notes-fling.yaml`, `notes-drag.py` (iOS), `notes-drag-android.sh` (Android: seeds via adb root, drags with a held finger so auto-scroll runs) | see each file's header |
| `store/` | Seeds realistic reminders and takes the App Store screenshots | `.maestro/store/run-shots.sh <sim-udid> [en\|el]` |
| `e2e-android/` | Android smoke flow and adb helpers | see `e2e-android/README.txt` |

Notes flows: `+` opens a new text note at once (no Text/Checklist chooser); a new note is stored only when you press Save (`e2e/sub/new-note.yaml`), and Cancel with text asks "Discard this note?". Checklists start with `+`, More actions, Convert to checklist. The Pin / Archive / Delete bar appears only on a saved note, so `e2e/sub/new-pinned-note.yaml` saves, reopens, then pins. Filters are one button under the search bar that opens a sheet (`e2e/sub/notes-filter.yaml` ticks one row and closes with Done; `notes-filter-open.yaml` opens it for several ticks; `notes-edit-categories.yaml` opens the Categories screen from its last row).

Android flows never press a hardware Enter in a checklist (React Native's multiline field submits on key down and key up there, so one Enter adds two items): they tap "Add item" instead. After a long press on a note, use `e2e/sub/note-menu-action.yaml`: Android's menu keeps Archive and Delete behind "More actions".

Screenshots and logs go to `.superpowers/qa/<label>/<flow>/`, which is gitignored. Every line of the suite must end in `rc=0` before a release.
