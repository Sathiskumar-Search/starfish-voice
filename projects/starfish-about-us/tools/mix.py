import subprocess
S='assets/sfx/'; D=218.0
cues=[('whoosh-short.mp3', 0.35, 0.2), ('whoosh.mp3', 4.3, 0.22), ('whoosh.mp3', 43.75, 0.22), ('whoosh.mp3', 56.25, 0.22), ('whoosh.mp3', 80.85, 0.22), ('whoosh.mp3', 99.65, 0.22), ('whoosh.mp3', 113.35, 0.22), ('whoosh.mp3', 125.85, 0.22), ('whoosh.mp3', 160.25, 0.22), ('whoosh.mp3', 179.05, 0.22), ('whoosh-short.mp3', 34.0, 0.18), ('whoosh-short.mp3', 167.7, 0.18), ('whoosh-short.mp3', 205.1, 0.18), ('chime.mp3', 11.48, 0.16), ('chime.mp3', 14.04, 0.16), ('chime.mp3', 16.93, 0.16), ('chime.mp3', 25.62, 0.16), ('chime.mp3', 30.27, 0.16), ('chime.mp3', 20.85, 0.16), ('impact-bass-1.mp3', 51.040000000000006, 0.28), ('sparkle.mp3', 51.440000000000005, 0.22), ('sparkle.mp3', 60.730000000000004, 0.18), ('sparkle.mp3', 65.34, 0.18), ('riser.mp3', 76.96, 0.12), ('impact-bass-2.mp3', 78.36, 0.2), ('riser.mp3', 81.0, 0.1), ('riser.mp3', 96.8, 0.1), ('chime.mp3', 104.39, 0.15), ('chime.mp3', 110.27, 0.15), ('sparkle.mp3', 120.86999999999999, 0.2), ('chime.mp3', 128.26999999999998, 0.14), ('chime.mp3', 135.56, 0.14), ('chime.mp3', 143.33, 0.14), ('chime.mp3', 150.98, 0.14), ('sparkle.mp3', 165.5, 0.22), ('impact-bass-1.mp3', 178.0, 0.22), ('riser.mp3', 180.53, 0.12), ('impact-bass-2.mp3', 182.83, 0.24), ('whoosh-short.mp3', 188.27, 0.18), ('chime.mp3', 189.05, 0.14), ('chime.mp3', 191.3, 0.14), ('chime.mp3', 193.77, 0.14), ('chime.mp3', 197.51, 0.14), ('impact-bass-1.mp3', 202.04, 0.24), ('sparkle.mp3', 211.44, 0.2), ('impact-bass-2.mp3', 214.2, 0.26), ('chime.mp3', 214.8, 0.22)]
inp=['-i','assets/audio/vo.mp3','-i','music.wav']
fl=[f'[0:a]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur={D},volume=2.4,asplit=2[vo][sc]',
    '[1:a]aresample=44100,volume=0.55[mu]','[mu][sc]sidechaincompress=threshold=0.05:ratio=5:attack=40:release=600[mud]']
lab=['[vo]','[mud]']
for i,(f,t,v) in enumerate(cues):
    inp+=['-i',S+f]; k=i+2
    fl.append(f'[{k}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:4,volume={v},adelay={int(t*1000)}|{int(t*1000)}[s{i}]'); lab.append(f'[s{i}]')
fl.append(''.join(lab)+f'amix=inputs={len(lab)}:normalize=0:duration=longest,atrim=0:{D},alimiter=limit=0.95[out]')
subprocess.run(['ffmpeg','-y','-v','error']+inp+['-filter_complex',';'.join(fl),'-map','[out]','-ar','44100','mix.wav'],check=True)
print('ok')
