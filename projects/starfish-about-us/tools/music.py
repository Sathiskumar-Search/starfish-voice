import numpy as np, wave
SR=44100; D=218.0; N=int(SR*D); bpm=96; beat=60/bpm; bar=beat*4
t=np.arange(N)/SR; L=np.zeros(N); R=np.zeros(N)
def n2f(n): return 440*2**((n-69)/12)
chords=[[48,55,60,64,67],[43,50,55,59,62],[45,52,57,60,64],[41,48,53,57,60]]  # C G Am F
def add(buf,start,sig):
    i=int(start*SR); j=min(N,i+len(sig)); 
    if i<N: buf[i:j]+=sig[:j-i]
rng=np.random.default_rng(3)
nb=int(D/bar)+1
for b in range(nb):
    s=b*bar; ch=chords[b%4]; ln=bar
    tt=np.arange(int(ln*SR))/SR; env=np.minimum(1,tt/0.6)*np.minimum(1,(ln-tt)/0.5)
    pad=sum(np.sin(2*np.pi*n2f(n)*tt+0.3*np.sin(2*np.pi*0.3*tt))+0.3*np.sin(2*np.pi*n2f(n)*2.003*tt) for n in ch)*env*0.035
    add(L,s,pad); add(R,s,pad*0.95)
    bass=np.sin(2*np.pi*n2f(ch[0]-12)*tt)*np.exp(-tt*1.2)*0.16; add(L,s,bass); add(R,s,bass)
    if s<6 or s>D-6: continue
    # pluck arp 8ths
    pat=[ch[1]+12,ch[2]+12,ch[3]+12,ch[2]+12,ch[4]+12,ch[3]+12,ch[2]+12,ch[3]+12]
    for k,nn in enumerate(pat):
        ts=np.arange(int(0.45*SR))/SR; f=n2f(nn)
        pl=(np.sin(2*np.pi*f*ts)+0.4*np.sin(4*np.pi*f*ts))*np.exp(-ts*7)*0.05
        pan=0.5+0.3*np.sin(k); add(L,s+k*beat/2,pl*(1-pan)*1.4); add(R,s+k*beat/2,pl*pan*1.4)
    if s<12: continue
    for k in range(4):
        ts=np.arange(int(0.3*SR))/SR
        kick=np.sin(2*np.pi*(50+90*np.exp(-ts*30))*ts)*np.exp(-ts*9)*0.22
        add(L,s+k*beat,kick); add(R,s+k*beat,kick)
        for h in (0.5,):
            sh=rng.standard_normal(int(0.06*SR)); sh=np.diff(sh,prepend=0)*np.exp(-np.arange(len(sh))/SR*60)*0.03
            add(L,s+(k+h)*beat,sh); add(R,s+(k+h)*beat,sh*0.8)
fade=np.minimum(1,t/2)*np.minimum(1,(D-t)/3)
st=np.stack([L,R],1)*fade[:,None]; st/=np.abs(st).max()/0.8
w=wave.open('sf_about/music.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st*32767).astype('<i2').tobytes()); w.close(); print('music ok')
