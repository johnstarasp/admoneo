#!/bin/bash
S=$1
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
adb -s $S install -r "$ROOT"/android/app/build/outputs/apk/debug/app-debug.apk
adb -s $S reverse tcp:8081 tcp:8081
SDK=$(adb -s $S shell getprop ro.build.version.sdk | tr -d '\r')
[ $SDK -ge 33 ] && adb -s $S shell pm grant com.johnstarasp.reminderapp android.permission.POST_NOTIFICATIONS
echo sdk=$SDK
