#!/bin/bash
# Adds finished one-time reminders (done / missed / skipped) to the simulator's DB so History has content.
# usage: history-seed.sh <sim-udid> en|el   (app must be stopped; relaunch after)
set -e
U=$1; L=$2
D=$(xcrun simctl get_app_container "$U" com.johnstarasp.reminderapp data)
DB="$D/Documents/SQLite/reminders.db"
# Today 00:00 local, in ms
T0=$(( $(date -j -f "%Y-%m-%d %H:%M:%S" "$(date +%Y-%m-%d) 00:00:00" +%s) * 1000 ))
H=3600000; DAY=86400000
if [ "$L" = el ]; then
  N=("Τηλέφωνο στον υδραυλικό" "Ανανέωση διαβατηρίου" "Ραντεβού για σέρβις αυτοκινήτου" "Δώρο γενεθλίων" "Πότισμα στον κήπο" "Πρωινό τρέξιμο")
else
  N=("Call the plumber" "Renew the passport" "Book the car service" "Buy a birthday gift" "Water the garden" "Morning run")
fi
# title-index | scheduled (offset from today 00:00) | status | completed offset | snoozes
ROWS=(
  "0|$((-1*DAY + 10*H))|done|$((-1*DAY + 10*H + 240000))|0"
  "1|$((-1*DAY + 13*H))|done|$((-1*DAY + 13*H + 1500000))|1"
  "2|$((-1*DAY + 18*H))|missed||0"
  "3|$((-2*DAY + 9*H))|done|$((-2*DAY + 9*H + 600000))|2"
  "4|$((-2*DAY + 19*H))|skipped|$((-2*DAY + 12*H))|0"
  "5|$((-3*DAY + 7*H))|done|$((-3*DAY + 7*H + 120000))|0"
)
SQL="BEGIN;"
for r in "${ROWS[@]}"; do
  IFS='|' read -r i s st c sn <<< "$r"
  id=$(uuidgen | tr A-Z a-z); at=$((T0 + s)); comp=NULL; [ -n "$c" ] && comp=$((T0 + c))
  title=${N[$i]//\'/\'\'}
  SQL+="INSERT INTO reminders (id,title,note,alert_mode,schedule_json,snooze_minutes,status,created_at,updated_at,deleted_at) VALUES ('$id','$title',NULL,'notification','{\"type\":\"once\",\"dueAt\":$at}',10,'completed',$((at - DAY)),$at,NULL);"
  SQL+="INSERT INTO occurrences (id,reminder_id,scheduled_at,fire_at,status,snooze_count,completed_at,updated_at,deleted_at,planned_tz) VALUES ('$id@$at','$id',$at,$at,'$st',$sn,$comp,$at,NULL,'Europe/Athens');"
done
SQL+="DELETE FROM sync_outbox; COMMIT;"
sqlite3 "$DB" "$SQL"
echo "seeded ${#ROWS[@]} history rows into $DB"
