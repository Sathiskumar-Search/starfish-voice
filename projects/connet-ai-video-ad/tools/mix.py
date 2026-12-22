import subprocess
S="assets/sfx/"
cues=[(0.0,"glitch-1",.8),(0.3,"impact-bass-1",.6),(1.2,"whoosh-short",.5),(1.67,"whoosh-short",.35),(2.6,"whoosh-short",.35),(3.57,"whoosh-short",.35),(4.5,"whoosh",.4),(5.75,"riser",.35),(6.4,"impact-bass-2",.8),(7.36,"whoosh-cinematic",.6),
(7.38,"impact-bass-1",.5),(8.37,"whoosh-short",.5),(9.2,"whoosh-short",.5),(10.3,"whoosh-short",.5),(11.23,"whoosh-short",.5),(12.0,"whoosh-short",.5),(12.75,"whoosh",.5),(13.39,"impact-bass-2",.6),
(14.25,"whoosh-short",.3),(14.6,"whoosh-short",.3),(15.64,"sparkle",.5),(17.14,"chime",.4),(18.45,"whoosh-cinematic",.5),(19.7,"whoosh-short",.5),(20.8,"whoosh-short",.5),(21.8,"whoosh-short",.5),
(22.85,"impact-bass-1",.5),(22.88,"whoosh-short",.3),(23.57,"whoosh-short",.3),(24.2,"whoosh-short",.3),(24.79,"chime",.45),(26.13,"whoosh",.5),(26.2,"whoosh-short",.25),(26.56,"whoosh-short",.25),(26.92,"whoosh-short",.25),(27.28,"whoosh-short",.25),(27.8,"impact-bass-2",.6),
(29.19,"whoosh",.4),(30.17,"whoosh-cinematic",.45),(30.6,"sparkle",.45),(32.1,"impact-bass-1",.6),(32.7,"glitch-1",.3),(33.65,"whoosh-short",.4),(33.9,"riser",.2),(34.77,"whoosh-short",.4),(36.3,"whoosh",.4),(37.05,"impact-bass-2",.6),(37.98,"whoosh-short",.5),(39.62,"impact-bass-1",.5),(40.45,"impact-bass-2",.7),(40.97,"whoosh-cinematic",.6),(41.05,"chime",.6),(42.2,"sparkle",.4)]
inp=["-i","../cn2/vo_all.wav"];f="[0:a]aformat=sample_rates=48000:channel_layouts=stereo,apad=whole_dur=44.7[v];";mx="[v]"
for i,(t,n,g) in enumerate(cues):
    inp+=["-i",S+n+".mp3"]
    f+=f"[{i+1}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:2.2,afade=t=out:st=1.6:d=0.6,volume={g*0.22:.3f},adelay={int(t*1000)}:all=1[s{i}];";mx+=f"[s{i}]"
f+=mx+f"amix=inputs={len(cues)+1}:normalize=0:duration=first,alimiter=limit=0.95[o]"
subprocess.run(["ffmpeg","-y","-v","error",*inp,"-filter_complex",f,"-map","[o]","-t","44.7","mix.wav"],check=True)
