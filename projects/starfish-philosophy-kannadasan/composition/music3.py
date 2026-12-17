# Calm reflective bed: warm pads, soft plucked arpeggio, low drone. 72 bpm, 100 s, no drums.
import numpy as np, scipy.io.wavfile as w, sys
sr=44100; dur=100.0; n=int(sr*dur); L=np.zeros(n); R=np.zeros(n)
bpm=72; beat=60/bpm; bar=beat*4
f=lambda m:440*2**((m-69)/12)
ch=[[50,57,62,65,69],[46,53,58,62,65],[43,50,55,58,62],[45,52,57,61,64]]  # Dm Bb Gm A
nb=int(dur/bar)+1
for b in range(nb):
    s=int(b*bar*sr); c=ch[b%4]
    if s>=n: break
    ln=min(int(bar*sr*1.3),n-s); t=np.arange(ln)/sr
    e=np.minimum(1,t/1.2)*np.minimum(1,(ln/sr-t)/1.0)
    pad=sum(np.sin(2*np.pi*f(m)*t)+0.5*np.sin(2*np.pi*f(m)*1.004*t+1) for m in c[1:])/len(c)
    L[s:s+ln]+=pad*e*0.16; R[s:s+ln]+=pad*e*0.16
    dr=np.sin(2*np.pi*f(c[0]-12)*t)*e*0.18; L[s:s+ln]+=dr; R[s:s+ln]+=dr
    arp=[c[2]+12,c[3]+12,c[4]+12,c[3]+12]
    if b>=1:
      for k in range(8):
        a=s+int(k*beat/2*sr); al=int(0.9*sr)
        if a+al>n: break
        at=np.arange(al)/sr; m=arp[k%4]
        sig=(np.sin(2*np.pi*f(m)*at)+0.25*np.sin(2*np.pi*f(m)*3*at))*np.exp(-at*4)*0.07
        p=0.3 if k%2 else 0.7; L[a:a+al]+=sig*(1-p)*2; R[a:a+al]+=sig*p*2
for d,g in ((0.043,0.3),(0.071,0.22),(0.113,0.16),(0.19,0.1)):
    k=int(d*sr); L[k:]+=R[:-k]*g; R[k:]+=L[:-k]*g
fade=np.ones(n); fade[:int(2*sr)]=np.linspace(0,1,int(2*sr)); fade[-int(3*sr):]=np.linspace(1,0,int(3*sr))
st=np.stack([L*fade,R*fade],1); st/=np.abs(st).max()*1.12
w.write(sys.argv[1],sr,(st*32767).astype(np.int16))
