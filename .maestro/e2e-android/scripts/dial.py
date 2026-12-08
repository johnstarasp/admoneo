#!/usr/bin/env python3
# dial.py serial offset_minutes : with the Android clock-dial time picker open, set time = now+offset, tap OK
import sys,subprocess,re,math,time,datetime
S=sys.argv[1]; off=int(sys.argv[2])
def sh(*a): return subprocess.run(['adb','-s',S,'shell',*a],capture_output=True,text=True).stdout
def dump():
    sh('uiautomator','dump','/sdcard/u.xml'); return subprocess.run(['adb','-s',S,'exec-out','cat','/sdcard/u.xml'],capture_output=True,text=True).stdout
def nodes(x):
    out=[]
    for m in re.finditer(r'<node [^>]*>',x):
        n=m.group(0); t=re.search(r' text="([^"]*)"',n).group(1); d=re.search(r'content-desc="([^"]*)"',n).group(1)
        b=list(map(int,re.findall(r'\d+',re.search(r'bounds="([^"]*)"',n).group(1)))); out.append((t,d,b))
    return out
def ctr(b): return ((b[0]+b[2])//2,(b[1]+b[3])//2)
def tap(x,y): sh('input','tap',str(int(x)),str(int(y)))
now=datetime.datetime.strptime(sh('date','+%H:%M:%S').strip(),'%H:%M:%S')
tgt=now+datetime.timedelta(minutes=off); H=tgt.hour; M=tgt.minute
ns=nodes(dump())
def find(desc=None,text=None):
    for t,d,b in ns:
        if (desc is not None and d==desc) or (text is not None and t==text): return b
twelve=ctr(find(desc='12')); six=ctr(find(desc='6'))
cx=twelve[0]; cy=(twelve[1]+six[1])/2; r=(six[1]-twelve[1])/2
is24 = find(text='AM') is None and find(text='PM') is None and find(text='am') is None
if is24:
    h=H; ang=(h%12)*30
    rr = r if (h==0 or h>12) else r*0.62  # inner ring for 1-12 on some pickers? fall back: outer ring = 1-12 (Material3: outer 1..12?, inner 13..00)
    # Material: outer ring 00? tap via desc if available
    b=find(desc=str(H)) or find(desc='%02d'%H)
    if b: tap(*ctr(b))
    else:
        tap(cx+rr*math.sin(math.radians(ang)), cy-rr*math.cos(math.radians(ang)))
else:
    ap='PM' if H>=12 else 'AM'
    b=find(text=ap) or find(text=ap.lower()); tap(*ctr(b)); time.sleep(0.4)
    h12=H%12 or 12; b=find(desc=str(h12)); tap(*ctr(b))
time.sleep(0.8)
ang=M*6; tap(cx+r*math.sin(math.radians(ang)), cy-r*math.cos(math.radians(ang)))
time.sleep(0.5)
ns=nodes(dump())
vals=[t for t,d,b in ns if re.fullmatch(r'\d{1,2}',t)]
print('target %02d:%02d picker shows'%(H,M), vals[:2], 'AM/PM:',[t for t,d,b in ns if t in('AM','PM')])
b=find(text='OK'); tap(*ctr(b))
