#!/usr/bin/env bash
# Rough cold-start timing on an iOS simulator: kill, launch, grab a screenshot every ~0.25 s for 6 s.
# Usage: launch-timing.sh <udid> <outdir>
UDID=$1; OUT=$2; mkdir -p "$OUT"; rm -f "$OUT"/t-*.png
xcrun simctl terminate "$UDID" com.johnstarasp.reminderapp 2>/dev/null; sleep 1
T0=$(python3 -c 'import time;print(time.time())')
xcrun simctl launch "$UDID" com.johnstarasp.reminderapp >/dev/null
for i in $(seq 1 24); do
  T=$(python3 -c "import time;print(f'{time.time()-$T0:05.2f}')")
  xcrun simctl io "$UDID" screenshot --type=png "$OUT/t-$T.png" >/dev/null 2>&1
done
ls "$OUT"
