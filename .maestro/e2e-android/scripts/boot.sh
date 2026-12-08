#!/bin/bash
# boot.sh AVD -> prints serial
AVD=$1; SP=$(dirname $0)
nohup ~/Library/Android/sdk/emulator/emulator -avd $AVD -no-snapshot-save -no-boot-anim > $SP/emu-$AVD.log 2>&1 &
for i in $(seq 1 60); do S=$(adb devices | grep -v 5554 | grep emulator | awk '{print $1}' | head -1); [ -n "$S" ] && break; sleep 3; done
adb -s $S wait-for-device
for i in $(seq 1 100); do [ "$(adb -s $S shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; sleep 3; done
sleep 5; echo $S
