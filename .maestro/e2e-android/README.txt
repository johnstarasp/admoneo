Android QA helpers (used for .superpowers/qa/report-android.md).
01-smoke.yaml: maestro --device <serial> test .maestro/e2e-android/01-smoke.yaml
scripts/: adb-based helpers. boot.sh <AVD> -> serial; sweep.sh <serial> <AVD> installs, cold-launches,
creates reminders and saves screenshots to .superpowers/qa/android/<AVD>/; add_at.sh <serial> "Title%sWords" <minutes> <Alarm|Notification|"Alarm + notification">
creates a reminder N minutes ahead via the Pick… date/time dialogs (dial.py drives the clock dial). tap.py taps by text/content-desc.
Note: the scripts reference sibling files via $(dirname $0).
