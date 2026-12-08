# End-to-end flows (Maestro)

Run them against a **release** build installed on a simulator or emulator. Always name the device: without `--device`, Maestro drives whatever Android emulator is running.

| Folder | What it holds | How to run it |
|---|---|---|
| `e2e/` | The pre-release suite: cold launch, add, edit, home actions, detail, history, settings, dark mode + Greek tour | `.maestro/e2e/suite.sh <udid> <label>` (all flows) or `.maestro/e2e/run.sh <udid> <label> <flow.yaml>` (one flow) |
| `e2e/sub/` | Shared steps the flows call (allow prompts, add a reminder, set theme and language, …) | — |
| `scratch/` | Extra checks: calendar reveal, name card, header language | `.maestro/e2e/run.sh <udid> <label> .maestro/scratch/<flow>.yaml` |
| `perf/` | Seeding and navigation-timing flows used for speed measurements | — |
| `store/` | Seeds realistic reminders and takes the App Store screenshots | `.maestro/store/run-shots.sh <sim-udid> [en\|el]` |
| `e2e-android/` | Android smoke flow and adb helpers | see `e2e-android/README.txt` |

Screenshots and logs go to `.superpowers/qa/<label>/<flow>/`, which is gitignored. Every line of the suite must end in `rc=0` before a release.
