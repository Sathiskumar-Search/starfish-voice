import json,subprocess
SP=1.14
sil=[(1.545,1.899),(2.606,2.967),(3.730,4.070),(4.943,5.749),(7.623,7.911),(8.926,9.236),(10.153,10.560),(11.369,12.016),(13.136,13.982),(14.782,15.038),(16.627,17.281),(17.873,18.135),(18.983,19.504),(20.941,21.259),(22.0,22.27),(23.725,24.266),(25.120,25.548),(27.057,27.854),(29.565,30.018),(31.511,31.903),(32.529,32.834)]
END=33.5
A=(0,9.0); B=(22.1,33.5)
def pres(t): return t<A[1] or t>=B[0]
cuts=[]
for s,e in sil:
    d=e-s
    if pres(s) and pres(e):
        if d>0.45: cuts.append((s+0.11,e-0.11))
    else:
        if d>0.26: cuts.append((s+0.07,e-0.07))
keep=[];p=0
for s,e in cuts:
    keep.append((p,s));p=e
keep.append((p,END))
def m(t):
    acc=0
    for s,e in keep:
        if t<=s: break
        acc+=min(t,e)-s
    return round(acc/SP,3)
# audio
parts=[];f=""
for i,(s,e) in enumerate(keep):
    f+=f"[0:a]atrim={s}:{e},asetpts=PTS-STARTPTS[a{i}];";parts.append(f"[a{i}]")
f+="".join(parts)+f"concat=n={len(keep)}:v=0:a=1,atempo={SP},highpass=f=80,equalizer=f=180:t=q:w=1:g=2.5,equalizer=f=3500:t=q:w=1:g=2,acompressor=threshold=-20dB:ratio=3:attack=5:release=80:makeup=3,loudnorm=I=-15:TP=-1.5:LRA=7[o]"
subprocess.run(["ffmpeg","-y","-v","error","-i","vo.mp3","-filter_complex",f,"-map","[o]","-ar","48000","vo_fast.wav"],check=True)
def vid(src,off,rng,out):
    ks=[(max(s,rng[0])-off,min(e,rng[1])-off) for s,e in keep if e>rng[0] and s<rng[1]]
    f="";ps=[]
    for i,(s,e) in enumerate(ks):
        f+=f"[0:v]trim={s:.3f}:{e:.3f},setpts=PTS-STARTPTS[v{i}];";ps.append(f"[v{i}]")
    f+="".join(ps)+f"concat=n={len(ks)}:v=1:a=0,setpts=PTS/{SP},fps=25[o]"
    subprocess.run(["ffmpeg","-y","-v","error","-i",src,"-filter_complex",f,"-map","[o]","-c:v","libx264","-crf","14","-g","1","-pix_fmt","yuv420p",out],check=True)
vid("lipA.mp4",0,A,"../cn_ai/assets/presA.mp4")
vid("lipB.mp4",22.1,B,"../cn_ai/assets/presB.mp4")
marks={k:m(v) for k,v in dict(hook=0,cam=1.9,studio=2.97,shoot=4.07,all_ai=5.75,ai_word=7.9,A_end=9.0,actors=9.24,loc=10.56,real=12.02,prod=13.98,offer=15.04,reels=17.28,face=18.14,voice=19.5,brand=20.2,lang=21.26,B_start=22.1,me=22.27,cost=24.27,wait=25.55,need=27.85,msg=30.02,lets=31.9,grow=32.83,end=33.5).items()}
json.dump(marks,open("marks.json","w"),indent=1);print(marks)
