import json,subprocess
SP=1.14
sil=[(1.252,1.664),(2.698,3.502),(4.375,4.625),(5.611,6.257),(6.958,7.287),(8.097,8.345),(8.999,9.337),(9.915,10.204),(10.729,11.177),(12.506,13.269),(14.999,15.301),(16.665,17.436),(18.392,18.821)]
groups=[("c",6.20,8.20,0.55),("a",0.0,2.76,0.1),("b",3.44,5.67,0.1),("d",8.29,12.57,0.1),("e",13.21,16.72,0.12),("f",17.38,20.75,0.25)]
words=dict(c1=6.26,c2=7.29,a1=0.0,a2=1.66,b1=3.5,b2=4.62,d1=8.35,d2=9.34,d3=10.2,d4=11.18,e1=13.27,e2=15.3,f1=17.44,f2=18.82)
segs=[];marks={};acc=0.0
for name,gs,ge,pad in groups:
    p=gs;ks=[]
    for s,e in sil:
        if s>gs and e<ge and e-s>0.26:
            ks.append((p,s+0.07));p=e-0.07
    ks.append((p,ge))
    for k,t in words.items():
        if k[0]==name:
            a=acc
            for s,e in ks:
                if t<=s: break
                a+=min(t,e)-s
            marks[k]=a
    for s,e in ks: segs.append((s,e));acc+=e-s
    marks[name+"_end"]=acc
    segs.append(("sil",pad*SP));acc+=pad*SP
f="";ps=[]
for i,s in enumerate(segs):
    if s[0]=="sil": f+=f"anullsrc=r=44100:cl=mono,atrim=0:{s[1]:.3f}[a{i}];"
    else: f+=f"[0:a]atrim={s[0]}:{s[1]},asetpts=PTS-STARTPTS,aformat=channel_layouts=mono[a{i}];"
    ps.append(f"[a{i}]")
chain="highpass=f=80,equalizer=f=180:t=q:w=1:g=2.5,equalizer=f=3500:t=q:w=1:g=2,acompressor=threshold=-20dB:ratio=3:attack=5:release=80:makeup=3,loudnorm=I=-15:TP=-1.5:LRA=7"
f+="".join(ps)+f"concat=n={len(segs)}:v=0:a=1,atempo={SP},{chain}[o]"
subprocess.run(["ffmpeg","-y","-v","error","-i","vo2.mp3","-filter_complex",f,"-map","[o]","-ar","48000","-ac","1","vo2_fast.wav"],check=True)
L=acc/SP; T0=16.35
m={k:round(T0+v/SP,3) for k,v in marks.items()}; m["L"]=round(L,3); m["T0"]=T0
# join: part1 [0,T0] + vo2 + part2
subprocess.run(["ffmpeg","-y","-v","error","-i","vo_fast.wav","-i","vo2_fast.wav","-filter_complex",
 f"[0:a]atrim=0:{T0},asetpts=PTS-STARTPTS,aformat=channel_layouts=mono[p1];[0:a]atrim={T0},asetpts=PTS-STARTPTS,aformat=channel_layouts=mono[p2];[p1][1:a][p2]concat=n=3:v=0:a=1[o]","-map","[o]","-ar","48000","vo_all.wav"],check=True)
json.dump(m,open("marks2.json","w"));print(m)
