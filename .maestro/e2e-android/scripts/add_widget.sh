#!/bin/bash
# add_widget.sh serial "Next reminder"|"Today" dropX dropY
# Places an Admoneo home screen widget with the Pixel launcher: long-press the home screen, Widgets, expand Admoneo,
# then drag the widget's preview (found above its label) to (dropX, dropY). Maestro cannot hold a drag, so adb
# motion events do it. Start on an empty spot of the home screen.
S=$1; NAME=$2; X=$3; Y=$4
adb() { command adb -s "$S" "$@"; }
# Centre of the first node whose text is exactly $1 ("x y"), from a fresh UI dump.
centre() {
  adb shell uiautomator dump /sdcard/hw.xml >/dev/null
  adb shell cat /sdcard/hw.xml | tr '>' '\n' | grep "text=\"$1\"" | head -1 |
    sed -E 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/' |
    awk '{ printf "%d %d", ($1 + $3) / 2, ($2 + $4) / 2 }'
}
adb shell input keyevent HOME; sleep 1
adb shell input swipe 360 760 360 760 1200; sleep 1
read -r wx wy <<< "$(centre Widgets)"; [ -z "$wx" ] && { echo "no Widgets menu"; exit 1; }
adb shell input tap "$wx" "$wy"; sleep 2
read -r ax ay <<< "$(centre Admoneo)"; [ -z "$ax" ] && { echo "Admoneo not in the picker"; exit 1; }
adb shell input tap "$ax" "$ay"; sleep 1.5
# Scroll until the label is on screen, then grab the preview 120 px above it.
for _ in 1 2 3 4; do
  read -r lx ly <<< "$(centre "$NAME")"
  [ -n "$lx" ] && [ "$ly" -gt 400 ] && break
  adb shell input swipe 360 1000 360 600 400; sleep 1
done
[ -z "$lx" ] && { echo "widget \"$NAME\" not found"; exit 1; }
gx=$lx; gy=$((ly - 120))
adb shell input motionevent DOWN "$gx" "$gy"; sleep 1.2
adb shell input motionevent MOVE "$gx" $((gy + 20)); sleep 0.6
adb shell input motionevent MOVE "$X" $((Y + 50)); sleep 0.8
adb shell input motionevent MOVE "$X" "$Y"; sleep 1
adb shell input motionevent UP "$X" "$Y"; sleep 2
adb shell input keyevent BACK
echo "placed $NAME"
