import subprocess
S='assets/sfx/'; D=100.0
cues=[('whoosh.mp3',0.1,0.3),('whoosh-short.mp3',0.35,0.3),('whoosh-short.mp3',2.6,0.3),('sparkle.mp3',5.6,0.25),
 ('whoosh.mp3',7.3,0.3),('whoosh-short.mp3',8.2,0.3),('impact-bass-1.mp3',10.9,0.22),('whoosh-short.mp3',13.15,0.3),
 ('whoosh.mp3',16.9,0.3),('impact-bass-2.mp3',18.96,0.22),('chime.mp3',21.45,0.3),('whoosh-cinematic.mp3',23.3,0.35),
 ('chime.mp3',24.6,0.3),('riser.mp3',26.9,0.18),('whoosh-short.mp3',28.6,0.25),('whoosh.mp3',31.55,0.3),
 ('whoosh-short.mp3',35.05,0.3),('impact-bass-1.mp3',36.75,0.3),('chime.mp3',37.55,0.25),
 ('impact-bass-2.mp3',39.55,0.35),('impact-bass-2.mp3',40.25,0.3),
 ('impact-bass-1.mp3',42.42,0.3),('impact-bass-1.mp3',43.22,0.3),('impact-bass-1.mp3',44.02,0.3),
 ('impact-bass-2.mp3',47.55,0.3),('impact-bass-2.mp3',48.05,0.3),('impact-bass-2.mp3',48.55,0.3),('sparkle.mp3',49.6,0.4),
 ('river.mp3',50.8,0.22),('chime.mp3',51.9,0.25),('river.mp3',56.4,0.25),('sparkle.mp3',61.8,0.35),
 ('whoosh.mp3',63.5,0.3),('whoosh-short.mp3',64.9,0.3),('sparkle.mp3',66.5,0.35),
 ('wind.mp3',69.15,0.2),('chime.mp3',69.75,0.25),('wind.mp3',73.7,0.18),
 ('whoosh-cinematic.mp3',78.3,0.3),('whoosh-short.mp3',81.85,0.3),('whoosh.mp3',83.4,0.3),('sparkle.mp3',85.5,0.3),
 ('whoosh-cinematic.mp3',87.1,0.3),('impact-bass-1.mp3',93.45,0.22),('chime.mp3',94.95,0.35),('whoosh.mp3',96.9,0.3),('sparkle.mp3',97.2,0.35)]
inp=['-i','assets/audio/vo.mp3','-i','music.wav']
fl=[f'[0:a]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur={D},volume=2.4,asplit=2[vo][sc]',
    '[1:a]aresample=44100,volume=0.55[mu]','[mu][sc]sidechaincompress=threshold=0.05:ratio=5:attack=40:release=600[mud]']
lab=['[vo]','[mud]']
for i,(f,t,v) in enumerate(cues):
    inp+=['-i',S+f]; k=i+2
    fl.append(f'[{k}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:3,volume={v},adelay={int(t*1000)}|{int(t*1000)}[s{i}]'); lab.append(f'[s{i}]')
fl.append(''.join(lab)+f'amix=inputs={len(lab)}:normalize=0:duration=longest,atrim=0:{D},alimiter=limit=0.95[out]')
subprocess.run(['ffmpeg','-y','-v','error']+inp+['-filter_complex',';'.join(fl),'-map','[out]','-ar','44100','mix.wav'],check=True)
print('ok')
