#!/bin/bash
# dump ui texts with bounds
adb -s $1 shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb -s $1 exec-out cat /sdcard/u.xml | python3 -c "
import sys,re
x=sys.stdin.read()
for m in re.finditer(r'<node [^>]*>',x):
  n=m.group(0)
  t=re.search(r' text=\"([^\"]*)\"',n).group(1); d=re.search(r'content-desc=\"([^\"]*)\"',n).group(1); b=re.search(r'bounds=\"([^\"]*)\"',n).group(1); c=re.search(r'clickable=\"([^\"]*)\"',n).group(1)
  if t or d: print(('C ' if c=='true' else '  ')+repr(t)+' | '+repr(d)+' '+b)
"
