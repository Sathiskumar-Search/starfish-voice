import json,re,os,html
B='/tmp/claude-0/s/546010440188/scratchpad'
tpl=open(B+'/tools_about/index.tpl.html').read()
d=json.load(open(B+'/about/cues.json'))
src=open(B+'/about/npm/package/index.js').read()
m=json.loads(src[src.index('{'):].rstrip().rstrip(';'))
paths=''.join('<path class="st" id="st_%s" d="%s"/>'%(l['id'],l['path']) for l in m['locations'])
logos=sorted(os.listdir(B+'/sf_about/assets/logos'))
lg=''.join('<img src="assets/logos/%s">'%f for f in logos)*2
REP=[('one lakh fifty thousand square feet','1,50,000 sq ft'),('fifty thousand square feet','50,000 sq ft'),('three thousand square feet','3,000 sq ft'),
 ('250 kilometre','250 km'),('CAD CAM','CAD/CAM'),('20 plus','20+'),('5000','5,000'),('300 plus','300+'),('21 plus','21+'),('a one-lakh-rupee budget','a ₹1 lakh budget')]
caps=[]
for a,b,t in d['CAP']:
    for x,y in REP: t=t.replace(x,y)
    caps.append([a,b,html.escape(t)])
data=json.dumps({'C':d['C'],'CAP':caps})
out=tpl.replace('__PATHS__',paths).replace('__LOGOS__',lg).replace('__DATA__',data)
open(B+'/sf_about/index.html','w').write(out)
print(len(out), [l['id'] for l in m['locations']])
