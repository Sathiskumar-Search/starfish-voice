import subprocess
S='assets/sfx/'; D=49.5
cues=[]
for t in [8.2,11.95,18.45,26.4,43.0]: cues.append(('whoosh.mp3',t-0.16,0.35,0,None,0))
cues+=[('whoosh-short.mp3',21.45,0.4,0,None,0),('whoosh-short.mp3',36.85,0.4,0,None,0),
 ('impact-bass-1.mp3',2.8,0.32,0,None,0),
 ('pop.mp3',8.3,0.35,0,None,0),('impact-bass-2.mp3',8.7,0.25,0,None,0),
 ('pop.mp3',9.0,0.3,0,None,0),('pop.mp3',9.9,0.3,0,None,0),
 ('pop.mp3',14.95,0.3,0,None,0),('ding.mp3',15.8,0.3,0,None,0),('pop.mp3',16.6,0.3,0,None,0),('ding.mp3',17.6,0.3,0,None,0),
 ('impact-bass-1.mp3',18.95,0.28,0,None,0),
 ('tick.mp3',21.79,0.45,0,None,0),('tick.mp3',23.81,0.45,0,None,0),('tick.mp3',24.59,0.45,0,None,0),
 ('impact-bass-2.mp3',26.7,0.28,0,None,0),
 ('swipe.mp3',28.75,0.35,0,None,0),('swipe.mp3',32.07,0.35,0,None,0),('swipe.mp3',34.47,0.35,0,None,0),
 ('impact-bass-1.mp3',37.08,0.25,0,None,0),
 ('ding.mp3',37.5,0.25,0,None,0),('ding.mp3',38.9,0.25,0,None,0),('ding.mp3',40.8,0.25,0,None,0),
 ('impact-bass-2.mp3',45.3,0.3,0,None,0),
 ('impact-bass-1.mp3',47.2,0.3,0,None,0),('chime.mp3',47.5,0.3,0,None,0)]
inp=['-i','assets/audio/vo.mp3','-i','music.wav']
fl=[f'[0:a]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur={D},volume=2.6,asplit=2[vo][sc]',
    '[1:a]aresample=44100,volume=0.6[mu]',
    '[mu][sc]sidechaincompress=threshold=0.05:ratio=5:attack=40:release=500[mud]']
lab=['[vo]','[mud]']
for i,(f,t,v,ts,td,fo) in enumerate(cues):
    inp+=['-i',S+f]; k=i+2
    ch=f'[{k}:a]aresample=44100,aformat=channel_layouts=stereo,volume={v},adelay={int(t*1000)}|{int(t*1000)}[s{i}]'
    fl.append(ch); lab.append(f'[s{i}]')
fl.append(''.join(lab)+f'amix=inputs={len(lab)}:normalize=0:duration=longest,atrim=0:{D},alimiter=limit=0.95[out]')
subprocess.run(['ffmpeg','-y','-v','error']+inp+['-filter_complex',';'.join(fl),'-map','[out]','-ar','44100','assets/audio/mix.wav'],check=True)
print('ok')
