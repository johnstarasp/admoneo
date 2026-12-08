#!/usr/bin/env bash
# App Store screenshots in English and Greek on one iOS simulator (use the 6.9" iPhone 17 Pro Max: 1320x2868).
# usage: .maestro/store/run-shots.sh <sim-udid> [en|el ...]
# Output: .superpowers/qa/store-shots/<lang>/<n>-<name>.png
set -u
U=$1; shift
LANGS=${*:-en el}
DIR=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$DIR/../.." && pwd)
APP=com.johnstarasp.reminderapp

xcrun simctl status_bar "$U" override --time 9:41 --dataNetwork wifi --wifiMode active --wifiBars 3 \
  --cellularMode active --cellularBars 4 --batteryState charged --batteryLevel 100

for L in $LANGS; do
  OUT="$ROOT/.superpowers/qa/store-shots/$L"; rm -rf "$OUT"; mkdir -p "$OUT"
  if [ "$L" = el ]; then
    LANG_NAME="Ελληνικά"
    T=("Άπλωμα ρούχων" "Βιταμίνες" "Τηλέφωνο στη μαμά" "Γυμναστήριο" "Ραντεβού στον οδοντίατρο")
    NEW="Παραλαβή από το καθαριστήριο"; DETAIL="Βιταμίνες.*"
  else
    LANG_NAME="English"
    T=("Take the laundry out" "Vitamins" "Call Mom" "Gym" "Dentist appointment")
    NEW="Pick up the dry cleaning"; DETAIL="Vitamins.*"
  fi
  COMMON=(-e "C_30=In 30 min|Σε 30 λεπτά" -e "C_1H=In 1 h|Σε 1 ώρα" -e "C_TONIGHT=Tonight .*|Απόψε .*"
          -e "C_TOMORROW=Tomorrow .*|Αύριο .*" -e "M_ALARM=Alarm|Ξυπνητήρι" -e "M_NOTIF=Notification|Ειδοποίηση"
          -e "M_BOTH=Alarm \\+ notification|Ξυπνητήρι \\+ ειδοποίηση" -e "R_DAILY=Daily|Κάθε μέρα" -e "R_WEEKLY=Weekly|Εβδομαδιαία")
  run() { maestro --device "$U" test --test-output-dir="$OUT/.run" "$@" 2>&1 | grep -E "FAILED|Error|✅|❌" | tail -8; }

  echo "== $L: seed"
  run -e "THEME=Light|Φωτεινή" -e "LANG=$LANG_NAME" -e "T1=${T[0]}" -e "T2=${T[1]}" -e "T3=${T[2]}" \
      -e "T4=${T[3]}" -e "T5=${T[4]}" "${COMMON[@]}" "$DIR/seed.yaml"
  xcrun simctl terminate "$U" $APP 2>/dev/null
  "$DIR/history-seed.sh" "$U" "$L"

  echo "== $L: shots"
  run -e "P=$L" -e "NEWTITLE=$NEW" -e "DETAIL=$DETAIL" "$DIR/shots.yaml"
  echo "== $L: dark home"
  run -e "P=$L" -e "DETAIL=$DETAIL" -e "LANG=$LANG_NAME" "$DIR/extra.yaml"

  find "$OUT/.run" -name "$L-*.png" -exec mv {} "$OUT"/ \;
  rm -rf "$OUT/.run"
  ls "$OUT"
done
xcrun simctl status_bar "$U" clear
