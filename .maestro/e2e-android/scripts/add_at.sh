#!/bin/bash
# add_at.sh serial "Title%sWords" offsetMin modeDesc(Alarm|Notification|Alarm + notification)
SP=$(dirname $0); S=$1
python3 $SP/tap.py $S "Add reminder" || exit 1; sleep 3.5
adb -s $S shell input text "$2"; sleep 0.5
python3 $SP/tap.py $S "Pick a date and time" || exit 1; sleep 2
python3 $SP/tap.py $S "OK" || exit 1; sleep 2
python3 $SP/dial.py $S $3; sleep 1.5
python3 $SP/tap.py $S "$4"; sleep 0.5
python3 $SP/tap.py $S "Add ·" --prefix; sleep 2
