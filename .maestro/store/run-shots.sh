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
    NT=("Λίστα για το σούπερ μάρκετ" "Σαββατοκύριακο στο Ναύπλιο" "Ατζέντα συνάντησης ομάδας" "Δώρο για τη Μαρία" "Ιδέες για την εφαρμογή")
    NB=("" "Κράτηση ξενοδοχείου και παραλιακός περίπατος" "Στόχοι του τριμήνου και επόμενα βήματα" "Βιβλίο ή ένα όμορφο φυτό" "Ένα πρόγραμμα για καθημερινές συνήθειες")
    NI=("Γάλα" "Αυγά" "Ψωμί" "Ντομάτες" "Καφές")
    CAT=("Ψώνια" "Δουλειά" "Προσωπικά" "Ιδέες"); CHECK="Λίστα για το σούπερ.*"
  else
    LANG_NAME="English"
    T=("Take the laundry out" "Vitamins" "Call Mom" "Gym" "Dentist appointment")
    NEW="Pick up the dry cleaning"; DETAIL="Vitamins.*"
    NT=("Weekly groceries" "Weekend in Nafplio" "Team meeting agenda" "Gift for Maria" "App ideas")
    NB=("" "Book the hotel and plan a seaside walk" "Quarter goals and next steps" "A book or a nice plant" "A simple planner for daily habits")
    NI=("Milk" "Eggs" "Bread" "Tomatoes" "Coffee")
    CAT=("Groceries" "Work" "Personal" "Ideas"); CHECK="Weekly groceries.*"
  fi
  COMMON=(-e "C_30=In 30 min|Σε 30 λεπτά" -e "C_1H=In 1 h|Σε 1 ώρα" -e "C_TONIGHT=Tonight .*|Απόψε .*"
          -e "C_TOMORROW=Tomorrow .*|Αύριο .*" -e "M_ALARM=Alarm|Ξυπνητήρι" -e "M_NOTIF=Notification|Ειδοποίηση"
          -e "M_BOTH=Alarm \\+ notification|Ξυπνητήρι \\+ ειδοποίηση" -e "R_DAILY=Daily|Κάθε μέρα" -e "R_WEEKLY=Weekly|Εβδομαδιαία")
  run() {
    local log; log=$(maestro --device "$U" test --test-output-dir="$OUT/.run" "$@" 2>&1); local rc=$?
    echo "$log" | grep -E "FAILED|Error|✅|❌" | tail -8; echo "rc=$rc"
  }

  echo "== $L: seed"
  run -e "THEME=Light|Φωτεινή" -e "LANG=$LANG_NAME" -e "T1=${T[0]}" -e "T2=${T[1]}" -e "T3=${T[2]}" \
      -e "T4=${T[3]}" -e "T5=${T[4]}" "${COMMON[@]}" "$DIR/seed.yaml"
  echo "== $L: notes"
  run -e "TITLE1=${NT[0]}" -e "TITLE2=${NT[1]}" -e "TITLE3=${NT[2]}" -e "TITLE4=${NT[3]}" -e "TITLE5=${NT[4]}" \
      -e "BODY2=${NB[1]}" -e "BODY3=${NB[2]}" -e "BODY4=${NB[3]}" -e "BODY5=${NB[4]}" \
      -e "ITEM1=${NI[0]}" -e "ITEM2=${NI[1]}" -e "ITEM3=${NI[2]}" -e "ITEM4=${NI[3]}" -e "ITEM5=${NI[4]}" \
      -e "CAT_G=${CAT[0]}" -e "CAT_W=${CAT[1]}" -e "CAT_P=${CAT[2]}" -e "CAT_I=${CAT[3]}" "$DIR/seed-notes.yaml"
  xcrun simctl terminate "$U" $APP 2>/dev/null
  "$DIR/history-seed.sh" "$U" "$L"

  echo "== $L: shots"
  run -e "P=$L" -e "NEWTITLE=$NEW" -e "DETAIL=$DETAIL" -e "CHECKLIST=$CHECK" \
      -e "FILTER1=${CAT[0]}" -e "FILTER2=${CAT[1]}" "$DIR/shots.yaml"
  echo "== $L: dark home"
  run -e "P=$L" -e "LANG=$LANG_NAME" "$DIR/extra.yaml"

  find "$OUT/.run" -name "$L-*.png" -exec mv {} "$OUT"/ \;
  rm -rf "$OUT/.run"
  ls "$OUT"
done
xcrun simctl status_bar "$U" clear
