#!/usr/bin/env python3
# tap.py serial label [--prefix] [--nth N] : taps the clickable-or-not node whose text or content-desc == label (or startswith with --prefix)
import sys,subprocess,re
S=sys.argv[1]; L=sys.argv[2]; pre='--prefix' in sys.argv; nth=int(sys.argv[sys.argv.index('--nth')+1]) if '--nth' in sys.argv else 0
subprocess.run(['adb','-s',S,'shell','uiautomator','dump','/sdcard/u.xml'],capture_output=True)
x=subprocess.run(['adb','-s',S,'exec-out','cat','/sdcard/u.xml'],capture_output=True,text=True).stdout
hits=[]
for m in re.finditer(r'<node [^>]*>',x):
    n=m.group(0); t=re.search(r' text="([^"]*)"',n).group(1); d=re.search(r'content-desc="([^"]*)"',n).group(1)
    ok=any((v.startswith(L) if pre else v==L) for v in (t,d) if v)
    if ok:
        b=list(map(int,re.findall(r'\d+',re.search(r'bounds="([^"]*)"',n).group(1)))); hits.append(b)
if len(hits)<=nth: print('NOTFOUND',L); sys.exit(1)
b=hits[nth]; subprocess.run(['adb','-s',S,'shell','input','tap',str((b[0]+b[2])//2),str((b[1]+b[3])//2)])
