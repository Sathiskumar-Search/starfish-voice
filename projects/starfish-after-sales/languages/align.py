import json, subprocess, re, sys, numpy as np, soundfile as sf
U=json.load(open('units.json'))
CUE=[0,2.86,4.45,8.74,12.04,14.98,19.01,21.79,23.81,24.59,26.77,28.79,32.11,34.51,37.13,38.54,40.43,43.02,45.37,46.27]
END=49.1
def sil(f):
    o=subprocess.run(['ffmpeg','-i',f,'-af','silencedetect=n=-38dB:d=0.18','-f','null','-'],capture_output=True,text=True).stderr
    s=[float(x) for x in re.findall(r'silence_start: ([\d.]+)',o)]; e=[float(x) for x in re.findall(r'silence_end: ([\d.]+)',o)]
    return list(zip(s,e))
res={}
for L in ['ta','hi','ml','kn','te']:
    subprocess.run(['ffmpeg','-v','error','-y','-i',f'{L}.mp3','-ac','1','-ar','44100',f'{L}.wav'],check=True)
    a,sr=sf.read(f'{L}.wav'); dur=len(a)/sr
    S=sil(f'{L}.mp3')
    sp0=S[0][1] if S and S[0][0]<0.05 else 0.0
    S=[x for x in S if x[0]>0.05 and x[1]<dur-0.05]
    spend=dur
    if S and S[-1][1]>=dur-0.1: spend=S[-1][0]
    w=[len(u.encode()) for u in U[L]]  # weight
    w=[len(u) for u in U[L]]
    cum=np.cumsum(w)/sum(w)
    exp=[sp0+(spend-sp0)*c for c in cum[:-1]]
    C=[((s+e)/2, e-s) for s,e in S]
    n=len(C); K=len(exp)
    W=np.array(w,float); rate=(spend-sp0-sum(c[1] for c in C)*0.5)/W.sum()
    pos=[sp0]+[c[0] for c in C]+[spend]   # node 0 start, 1..n candidates, n+1 end
    sdur=[0]+[c[1] for c in C]+[0]
    INF=1e18
    best=np.full((K+2,n+2),INF); arg=np.zeros((K+2,n+2),int); best[0][0]=0
    for k in range(1,K+2):
        for j in range(1,n+2):
            if k<=K and j==n+1: continue
            if k==K+1 and j!=n+1: continue
            e=W[k-1]*rate
            for p in range(0,j):
                if best[k-1][p]>=INF: continue
                d=pos[j]-pos[p]-(sdur[p]+sdur[j])/2
                c=best[k-1][p]+(d-e)**2/(e+0.3)-0.6*sdur[j]
                if c<best[k][j]: best[k][j]=c; arg[k][j]=p
    j=n+1; ch=[]
    for k in range(K+1,1,-1): j=arg[k][j]; ch.append(j-1)
    ch=ch[::-1]
    bnd=[sp0]+[None]*K+[spend]
    segs=[]; prev=sp0
    for i,j in enumerate(ch):
        s,e=S[j]; segs.append((prev,s)); prev=e
    segs.append((prev,spend))
    # place
    out=np.zeros(int(sr*(END+1.0))); pend=-1; place=[]
    for i,(s,e) in enumerate(segs):
        seg=a[int(s*sr):int(e*sr)]; d=len(seg)/sr
        st=max(CUE[i], pend+0.06)
        nxt=CUE[i+1] if i+1<len(CUE) else END
        avail=nxt-0.05-st
        t=min(1.3,max(1.0,d/avail)) if avail>0 else 1.3
        if t>1.001:
            sf.write('tmp.wav',seg,sr)
            subprocess.run(['ffmpeg','-v','error','-y','-i','tmp.wav','-af',f'atempo={t:.4f}','tmp2.wav'],check=True)
            seg,_=sf.read('tmp2.wav')
        i0=int(st*sr); out[i0:i0+len(seg)]+=seg; pend=st+len(seg)/sr
        place.append((round(st,2),round(pend,2),round(t,2),round(st-CUE[i],2)))
    out=out[:int(sr*49.5)]
    sf.write(f'{L}_vo.wav',out,sr)
    res[L]=place
    print(L,'dur',round(dur,2),'end',round(pend,2),'maxdrift',max(p[3] for p in place),'tempos',[p[2] for p in place])
json.dump(res,open('place.json','w'))
