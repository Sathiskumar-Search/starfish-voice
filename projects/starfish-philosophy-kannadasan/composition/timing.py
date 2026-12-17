import re, json, sys
sil = open(sys.argv[1]).read()
S = [float(x) for x in re.findall(r"silence_start: ([0-9.]+)", sil)]
E = [float(x) for x in re.findall(r"silence_end: ([0-9.]+)", sil)]
pauses = list(zip(S, E))
TOTAL = 97.07
# caption chunks per scene; [scene, text]
CH = json.load(open(sys.argv[2]))
anchors = {1:(0.0,24.0),2:(24.0,83.8),3:(83.8,TOTAL)}
def speech_segments(a,b):
    segs=[]; t=a
    for s,e in pauses:
        if e<=a or s>=b: continue
        if s>t: segs.append((t,s))
        t=max(t,e)
    if t<b: segs.append((t,b))
    return segs
def w(txt): return len(re.sub(r"[\s.,'‘’!?…–-]","",txt))
out=[]
for sc in (1,2,3):
    a,b = anchors[sc]
    items=[c for c in CH if c[0]==sc]
    segs=speech_segments(a,b); tot=sum(e-s for s,e in segs)
    total_w=sum(w(c[1]) for c in items)
    def at(frac):
        x=frac*tot
        for s,e in segs:
            if x<=e-s: return s+x
            x-=e-s
        return b
    cum=0
    bounds=[]
    for c in items:
        st=at(cum/total_w); cum+=w(c[1]); en=at(cum/total_w)
        bounds.append([st,en])
    # snap internal boundaries to nearest pause middle within 0.9s
    for i in range(len(bounds)-1):
        t=bounds[i][1]; best=None
        for s,e in pauses:
            if a<s<b and abs((s+e)/2-t)<0.9 and (best is None or abs((s+e)/2-t)<abs(best-t)): best=(s+e)/2
        if best: 
            for s,e in pauses:
                if abs((s+e)/2-best)<1e-6: bounds[i][1]=s; bounds[i+1][0]=e
    for c,(st,en) in zip(items,bounds):
        out.append({"s":sc,"t":c[1],"a":round(st,2),"b":round(en,2),"k":c[2] if len(c)>2 else ""})
json.dump(out,open(sys.argv[3],"w"),ensure_ascii=False,indent=0)
for o in out: print(o["s"],o["a"],o["b"],o["k"],o["t"])
