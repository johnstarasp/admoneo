#!/bin/bash
# sweep.sh serial AVD  : install, cold launch, standard screenshots, create reminders, fire notification + alarm
SP=$(dirname $0); S=$1; A=$2; T="python3 $SP/tap.py $S"; shot(){ $SP/shot.sh $S $A "$1" >/dev/null; }
$SP/setup.sh $S | tail -2
adb -s $S shell settings put global window_animation_scale 1; 
R=$(adb -s $S shell am start -W -n com.johnstarasp.reminderapp/.MainActivity | grep TotalTime); T0=$(date +%s)
for i in $(seq 1 60); do $SP/ui.sh $S | grep -q "All clear\|Reminders'" && break; sleep 2; done
echo "COLD: $R ; home visible after +$(( $(date +%s)-T0 ))s"
sleep 2; shot 01-home-consent
$T "No thanks"; sleep 1.5; shot 02-home-empty
$T "Add reminder"; sleep 4; adb -s $S shell input text "Water%splants"; sleep 1; shot 03-add-sheet-keyboard
adb -s $S shell input keyevent BACK; sleep 1; shot 04-add-sheet
$T "Tomorrow 9:00" --prefix; sleep 0.5; $T "Repeat, Never"; sleep 1; $T "Weekdays"; sleep 0.5; shot 05-add-repeat
$T "Snooze, 10 min"; sleep 1; $T "5 min"; sleep 0.5; shot 06-add-snooze
$T "Both" ; $T "Alarm + notification"; sleep 0.5
$T "Add ·" --prefix; sleep 2.5
$T "Add reminder"; sleep 4; adb -s $S shell input text "Call%sthe%sdentist"; sleep 0.5; adb -s $S shell input keyevent BACK; sleep 1; $T "In 1 h"; sleep 0.5; $T "Notification"; $T "Add ·" --prefix; sleep 2.5
$T "Add reminder"; sleep 4; adb -s $S shell input text "Stretch%sbreak"; sleep 0.5; $T "Pick a date and time"; sleep 2; shot 07-date-picker; $T OK; sleep 2; shot 08-time-picker; python3 $SP/dial.py $S 2; sleep 1.5; $T Notification; $T "Add ·" --prefix; sleep 2.5
shot 09-home-list
$T "Open settings"; sleep 2; shot 10-settings-top; adb -s $S shell input swipe 500 1800 500 300 400; sleep 1; shot 11-settings-mid; adb -s $S shell input swipe 500 1800 500 300 400; sleep 1; shot 12-settings-bottom
$SP/ui.sh $S | grep -E "Alarms|Notifications,"
$T "Navigate up"; sleep 1.5; $T "Open history"; sleep 2; shot 13-history; $T "Navigate up"; sleep 1.5
$T "Water plants" --prefix; sleep 2; shot 14-detail; adb -s $S shell input keyevent BACK; sleep 1.5
echo "--- waiting for notification"; 
