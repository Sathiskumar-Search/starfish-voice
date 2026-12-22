import subprocess
S="assets/sfx/"
cues=[(0.0,"impact-bass-1",.6),(1.62,"whoosh-short",.5),(1.66,"impact-bass-2",.5),(2.6,"impact-bass-2",.5),(3.57,"impact-bass-2",.5),(4.5,"whoosh",.4),(5.75,"riser",.3),(6.2,"impact-bass-1",.7),(7.2,"whoosh-cinematic",.6),
(8.37,"whoosh-short",.4),(9.2,"whoosh-short",.4),(10.3,"whoosh-short",.4),(11.23,"whoosh-short",.4),(12.0,"whoosh-short",.4),(12.75,"whoosh",.4),(13.39,"impact-bass-2",.5),
(15.64,"sparkle",.4),(17.14,"chime",.35),(18.45,"whoosh",.45),(19.7,"whoosh-short",.4),(20.8,"whoosh-short",.4),(21.8,"whoosh-short",.4),
(22.65,"whoosh-cinematic",.5),(24.79,"chime",.4),(26.13,"whoosh",.45),(27.8,"impact-bass-2",.5),(29.19,"whoosh",.4),(30.17,"whoosh-short",.4),(30.7,"sparkle",.4),
(31.9,"whoosh-cinematic",.55),(32.15,"impact-bass-1",.5),(33.65,"whoosh-short",.4),(36.28,"whoosh-short",.4),(37.98,"chime",.4),(39.6,"impact-bass-1",.45),(40.45,"impact-bass-2",.6),(40.8,"whoosh-cinematic",.6),(41.2,"chime",.5),(42.0,"sparkle",.35)]
inp=["-i","../cn2/vo_all.wav","-ss","1.75","-i","../cn4/music.mp3"]
f="[0:a]aformat=sample_rates=48000:channel_layouts=stereo,apad=whole_dur=44.7,asplit=2[v][vk];"
# music: low bed under the voice, ducked by the voice, lifted on the end card, faded out
f+="[1:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:44.7,volume=0.30,afade=t=in:st=0:d=0.25,volume='if(gt(t,40.9),1+min(1,(t-40.9)/0.6)*1.3,1)':eval=frame,afade=t=out:st=43.3:d=1.4[m0];[m0][vk]sidechaincompress=threshold=0.03:ratio=5:attack=15:release=320[m];"
mx="[v][m]"
for i,(t,n,g) in enumerate(cues):
    inp+=["-i",S+n+".mp3"]
    f+=f"[{i+2}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:2.2,afade=t=out:st=1.6:d=0.6,volume={g*0.20:.3f},adelay={int(t*1000)}:all=1[s{i}];";mx+=f"[s{i}]"
f+=mx+f"amix=inputs={len(cues)+2}:normalize=0:duration=first,alimiter=limit=0.95[o]"
subprocess.run(["ffmpeg","-y","-v","error",*inp,"-filter_complex",f,"-map","[o]","-t","44.7","mix.wav"],check=True)
