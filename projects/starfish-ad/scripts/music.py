# Minimal premium corporate bed: soft pad chords, plucked arp, light kick/hat, 112 bpm, 44 s
import numpy as np, scipy.io.wavfile as w, sys
sr=44100; dur=44.0; n=int(sr*dur); t=np.arange(n)/sr
bpm=112; beat=60/bpm; bar=beat*4
def note(m): return 440*2**((m-69)/12)
# progression Cmaj9 - Am7 - Fmaj7 - G(add9)  (1 bar each)
chords=[[48,55,64,67,74],[45,52,60,64,67],[41,48,57,64,69],[43,50,59,62,69]]
out=np.zeros(n); L=np.zeros(n); R=np.zeros(n)
def env_adsr(length,a,r):
    e=np.ones(length); ai=int(a*sr); ri=int(r*sr)
    e[:ai]=np.linspace(0,1,ai); e[-ri:]*=np.linspace(1,0,ri); return e
nb=int(dur/bar)+1
for b in range(nb):
    s=int(b*bar*sr); ch=chords[b%4]; ln=int(bar*sr*1.15)
    if s>=n: break
    ln=min(ln,n-s); tt=np.arange(ln)/sr; e=env_adsr(ln,0.6,0.7)
    pad=sum(np.sin(2*np.pi*note(m)*tt+0.3*np.sin(2*np.pi*0.2*tt))*0.5+np.sin(2*np.pi*note(m)*1.003*tt)*0.5 for m in ch)/len(ch)
    L[s:s+ln]+=pad*e*0.22; R[s:s+ln]+=pad*e*0.22
    # bass
    bl=int(beat*sr*0.9)
    for k in range(4):
        bs=s+int(k*beat*sr)
        if bs+bl>n: break
        bt=np.arange(bl)/sr; be=np.exp(-bt*3)
        bsig=np.sin(2*np.pi*note(ch[0]-12)*bt)*be*0.30
        L[bs:bs+bl]+=bsig; R[bs:bs+bl]+=bsig
    # arp 8ths
    arp=[ch[1]+12,ch[2]+12,ch[3]+12,ch[4]+12]
    for k in range(8):
        a_s=s+int(k*beat/2*sr); al=int(0.35*sr)
        if a_s+al>n: break
        at=np.arange(al)/sr; ae=np.exp(-at*9)
        m=arp[k%4]; sig=(np.sin(2*np.pi*note(m)*at)+0.3*np.sin(2*np.pi*note(m)*2*at))*ae*0.10
        pan=0.3 if k%2 else 0.7
        L[a_s:a_s+al]+=sig*(1-pan)*2; R[a_s:a_s+al]+=sig*pan*2
# drums from bar 1 (intro bar soft)
rng=np.random.default_rng(3)
for i in range(int(dur/beat)):
    s=int(i*beat*sr)
    if i>=4:
        kl=int(0.25*sr); kt=np.arange(kl)/sr
        f=50+90*np.exp(-kt*30); kick=np.sin(2*np.pi*np.cumsum(f)/sr)*np.exp(-kt*12)*0.45
        if s+kl<n: L[s:s+kl]+=kick; R[s:s+kl]+=kick
    for h in (0.5,):
        hs=s+int(h*beat*sr); hl=int(0.05*sr)
        if hs+hl<n and i>=2:
            noise=rng.standard_normal(hl); noise=np.diff(np.concatenate([[0],noise]))
            hh=noise*np.exp(-np.arange(hl)/sr*80)*0.05
            L[hs:hs+hl]+=hh*0.8; R[hs:hs+hl]+=hh
    if i>=4 and i%2==1:
        cl=int(0.12*sr); noise=rng.standard_normal(cl)
        clap=noise*np.exp(-np.arange(cl)/sr*30)*0.08
        L[s:s+cl]+=clap; R[s:s+cl]+=clap
# simple reverb-ish: add delayed copies
for d,g in ((0.031,0.25),(0.053,0.18),(0.089,0.12)):
    k=int(d*sr); L[k:]+=R[:-k]*g; R[k:]+=L[:-k]*g
# fade in/out
fi=int(1.0*sr); fo=int(3.0*sr)
fade=np.ones(n); fade[:fi]=np.linspace(0,1,fi); fade[-fo:]=np.linspace(1,0,fo)
st=np.stack([L*fade,R*fade],1); st/=np.abs(st).max()*1.12
w.write(sys.argv[1],sr,(st*32767).astype(np.int16))
