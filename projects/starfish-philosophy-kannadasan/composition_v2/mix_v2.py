import subprocess
S='assets/sfx/'; D=100.0
cues=[('whoosh-short.mp3',0.15,0.22),('whoosh-cinematic.mp3',7.15,0.28),('chime.mp3',8.45,0.25),('whoosh.mp3',10.85,0.25),
 ('sparkle.mp3',11.2,0.25),('chime.mp3',13.9,0.22),('whoosh.mp3',16.7,0.25),('riser.mp3',20.4,0.15),('chime.mp3',21.5,0.25),
 ('whoosh-cinematic.mp3',23.7,0.3),('chime.mp3',24.5,0.22),('whoosh.mp3',31.45,0.25),('whoosh-short.mp3',32.6,0.22),
 ('whoosh-cinematic.mp3',36.6,0.28),('chime.mp3',37.45,0.22),
 ('impact-bass-1.mp3',42.35,0.32),('impact-bass-1.mp3',43.35,0.32),('impact-bass-1.mp3',44.3,0.32),
 ('whoosh.mp3',46.25,0.25),('sparkle.mp3',49.3,0.35),('river.mp3',50.8,0.2),('chime.mp3',51.5,0.22),('river.mp3',56.5,0.2),
 ('sparkle.mp3',61.8,0.28),('whoosh.mp3',63.35,0.25),('sparkle.mp3',67.4,0.3),('wind.mp3',69.1,0.18),('chime.mp3',69.75,0.22),
 ('wind.mp3',73.8,0.15),('whoosh-cinematic.mp3',78.25,0.28),('impact-bass-2.mp3',79.3,0.22),('whoosh.mp3',83.3,0.25),
 ('sparkle.mp3',85.3,0.25),('whoosh-cinematic.mp3',86.95,0.28),('chime.mp3',94.95,0.3),('whoosh.mp3',96.85,0.25),('sparkle.mp3',97.2,0.32)]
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
