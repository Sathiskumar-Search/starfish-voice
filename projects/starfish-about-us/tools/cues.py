import json,re
SC='/tmp/claude-0/s/546010440188/scratchpad/'
t=open(SC+'about/tts.txt').read().split('] ',1)[1]
P=t.split(' [pause] ')
SPAN=[(0.84,4.23),(5.31,20.38),(20.61,33.60),(34.56,55.75),(56.75,80.21),(81.32,99.58),(99.87,113.01),
      (113.72,125.43),(126.22,142.73),(143.93,159.58),(160.65,166.97),(168.06,204.37),(205.47,213.73)]
SIL=[]
import subprocess
o=subprocess.run(['ffmpeg','-v','info','-i',SC+'about/vo.mp3','-af','silencedetect=n=-38dB:d=0.18','-f','null','-'],capture_output=True,text=True).stderr
st=[float(x) for x in re.findall(r'silence_start: ([0-9.]+)',o)]; en=[float(x) for x in re.findall(r'silence_end: ([0-9.]+)',o)]
SIL=list(zip(st,en))
def T(pi,phrase,snap=False):
    p=P[pi]; i=p.index(phrase); a,b=SPAN[pi]; x=a+i/len(p)*(b-a)
    if snap:
        best=None
        for s,e in SIL:
            if abs(e-x)<0.7 and (best is None or abs(e-x)<abs(best-x)): best=e
        if best: x=best
    return round(x,2)
C={}
def c(name,pi,ph,snap=False): C[name]=T(pi,ph,snap)
# journey
c('y2004',1,'2004'); c('nagarjun',1,'Nagarjun'); c('y2006',1,'garment washing',True); c('y2008',1,'full-time',True); c('y2010',1,'and a joint',True); c('china',1,'China')
c('y2011',2,'We expanded'); c('tiruppur',2,'Tiruppur'); c('y2013',2,'CAD CAM',True); c('y2018',2,'and a showroom-cum-call',True); c('blr',2,'Bengaluru')
c('y2023',3,'In 2023'); c('y2024',3,'followed in 2024',True); c('y2025',3,'In 2025',True); c('dubai',3,'Dubai'); c('y2026',3,'and in 2026',True); c('years21',3,'celebrating'); c('hyd',3,'Hyderabad')
c('locs',4,'Across'); c('chennai',4,'in places like',True); c('y2027',4,'Along with',True); c('pune',4,'Pune'); c('kol',4,'Kolkata'); c('del',4,'New Delhi'); c('neigh',4,'we are also',True); c('neigh2',4,'neighboring'); c('strength',4,'strengthening',True); c('km250',4,'250')
c('exp21',5,'With over'); c('supply',5,'we supply',True); c('textile',5,'as well as textile'); c('hosp',5,'for hospitals'); c('edu',5,'education'); c('ind',5,'industries and'); c('modern',5,'modern laundries'); c('heavy',5,'wherever'); c('trust',5,'earning',True); c('k5000',5,'5000')
c('mfg',6,'With a one'); c('cbe',6,'Coimbatore'); c('wh',6,'a fifty',True); c('palladam',6,'Palladam'); c('emp',6,'over 300',True); c('sales',6,'20 plus')
c('expc',7,'a three'); c('demo',7,'for live'); c('app',7,'smart service',True); c('min60',7,'and a response',True); c('grow',7,'we help',True)
c('inds',8,'Here is'); c('hospit',8,'Hospitality',True); c('hotels',8,'hotels'); c('linens',8,'bedsheets'); c('health',8,'Healthcare',True); c('hyg',8,'hygiene'); c('infect',8,'infection')
c('educ',9,'Education'); c('hostel',9,'hostels'); c('indus',9,'Industries and Textile',True); c('durable',9,'durable')
c('mod',10,'Modern'); c('lakh',10,'one-lakh')
c('vision',11,'Quality'); c('third',11,'third'); c('however',11,'However',True); c('no1',11,'number one company'); c('y2027b',11,'2027'); c('notturn',11,'This is not',True); c('turnover',11,'turnover'); c('sapp',11,'Through smart',True); c('s250',11,'service within',True); c('iot',11,'implementing',True); c('ahead',11,'we want',True); c('tech',11,'technique'); c('allno1',11,'and be number',True)
c('close',12,'Just'); c('sf',12,'Starting',True); c('wgt',12,'We grow')
# captions: split each paragraph into chunks of ~7 words
CAP=[]
for pi,p in enumerate(P):
    words=p.split(); chunks=[]; cur=[]
    for w in words:
        cur.append(w)
        if (len(cur)>=7 and (w.endswith(',') or w.endswith('.') or len(cur)>=10)) or w.endswith('.') and len(cur)>=4:
            chunks.append(' '.join(cur)); cur=[]
    if cur:
        if chunks and len(cur)<3: chunks[-1]+=' '+' '.join(cur)
        else: chunks.append(' '.join(cur))
    pos=0
    for ch in chunks:
        i=p.index(ch,pos); j=i+len(ch); pos=j
        a,b=SPAN[pi]; s=a+i/len(p)*(b-a); e=a+j/len(p)*(b-a)
        CAP.append([round(s,2),round(e,2),ch])
json.dump({'C':C,'CAP':CAP},open(SC+'about/cues.json','w'),indent=0)
for k,v in C.items(): print(k,v,end=' | ')
print(); print(len(CAP)); [print(x) for x in CAP[:12]]
