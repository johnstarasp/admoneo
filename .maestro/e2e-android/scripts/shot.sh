#!/bin/bash
# shot.sh serial avd name
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
D=$ROOT/.superpowers/qa/android/$2; mkdir -p $D
adb -s $1 exec-out screencap -p > $D/$3.png && echo $D/$3.png
