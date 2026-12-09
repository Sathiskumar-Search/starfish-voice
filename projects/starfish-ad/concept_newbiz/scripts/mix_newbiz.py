# Mix: voiceover + ducked music bed + SFX cued to the animations (new-business concept)
import subprocess
SFX='/tmp/claude-0/s/546010440188/scratchpad/sf/sfx'
VO='/home/user/starfish-voice/projects/starfish-ad/concept_newbiz/audio/vo_full.mp3'
END=51.0
c=[(0.0,'whoosh',-15),(0.03,'pop',-20),(0.72,'tick',-18),(1.04,'pop',-12),(1.9,'swipe',-16),(2.0,'tick',-19),
(3.36,'whoosh',-13),(3.95,'swipe',-15),(4.3,'swipe',-18),(4.48,'impact',-8),(4.48,'pop',-12),(4.5,'shimmer',-14),
(5.0,'whoosh',-11),(5.18,'boom',-10)]
c+=[(t-0.1,'pop',-12) for t in (5.6,6.48,7.44,8.4)]+[(t,'slot',-16) for t in (5.6,6.48,7.44,8.4)]
c+=[(9.45,'swipe',-15),(9.6,'whoosh',-12),(10.72,'impact',-12)]
c+=[(11.84+i*0.17,'flip1',-16) for i in range(7)]
c+=[(12.4,'pop',-12),(12.8,'ding',-13),(13.3,'whoosh',-16),(13.5,'swipe',-14)]
c+=[(13.9+i*0.22,'tick',-16) for i in range(5)]
c+=[(14.6,'riser',-15),(14.72,'pop',-13),(15.36,'pop',-12),
(16.4,'whoosh',-12),(16.64,'boom',-10),(18.56,'glitch',-8),(18.56,'impact',-8),
(19.12,'whoosh',-13),(19.4,'swipe',-14),(19.68,'impact',-12),(20.52,'swipe',-14),(20.8,'impact',-12),
(21.68,'tick',-18),(22.3,'pop',-13),(22.72,'fill',-12),(23.52,'zap',-9),(24.1,'whoosh',-14),
(24.3,'whoosh',-12),(24.56,'boom',-8),(24.8,'shimmer',-12),(25.75,'whoosh',-15),(26.4,'pop',-12),(27.04,'pop',-11),(27.5,'whir',-15),(28.05,'swipe',-15),
(28.1,'whoosh',-12),(28.45,'counter',-12),(29.0,'impact',-10),(29.12,'pop',-12),(30.25,'swipe',-15),
(30.4,'whoosh',-12),(31.84,'impact',-12),(32.4,'swipe',-13),(33.2,'swipe',-13),(34.45,'swipe',-13),(35.3,'whoosh',-15),(35.4,'pop',-12),(35.85,'swipe',-16),
(36.16,'tick',-16),(36.7,'pop',-12),(37.0,'whoosh',-18),(37.65,'pop',-12),(37.9,'whoosh',-16),(38.85,'pop',-12),(39.3,'whir',-15),(40.24,'pop',-11),(40.7,'ding',-14),
(41.35,'whoosh',-12),(41.5,'impact',-12),(42.92,'shimmer',-14),(43.68,'pop',-11),
(44.8,'whoosh',-13),(45.4,'swipe',-15),(45.8,'swipe',-14),(47.0,'ding',-16)]
c+=[(t-0.05,'tick',-17) for t in (46.48,46.72,46.96,47.52,47.84,48.36,48.64,48.96,49.24,49.48)]
c+=[(49.6,'whoosh',-12),(49.8,'boom',-10),(50.0,'shimmer',-13)]
args=['ffmpeg','-nostdin','-v','error','-y','-i',VO,'-i','music.wav']
fc=[f'[0:a]aresample=48000,loudnorm=I=-16:TP=-2:LRA=9,apad=whole_dur={END},asplit=2[vo][sc]',
    f'[1:a]aresample=48000,volume=-9dB,afade=t=out:st={END-1.4}:d=1.4[mu0]',
    '[mu0][sc]sidechaincompress=threshold=0.04:ratio=5:attack=20:release=350[mu]']
labels=['[vo]','[mu]']
for i,(t,n,g) in enumerate(c):
    args+=['-i',f'{SFX}/{n}.mp3']; k=i+2; ms=int(t*1000)
    fc.append(f'[{k}:a]aresample=48000,aformat=channel_layouts=stereo,volume={g}dB,adelay={ms}|{ms}[x{i}]'); labels.append(f'[x{i}]')
fc.append(''.join(labels)+f'amix=inputs={len(labels)}:normalize=0:duration=longest,atrim=0:{END},loudnorm=I=-14:TP=-1:LRA=11,aresample=48000[out]')
args+=['-filter_complex',';'.join(fc),'-map','[out]','-ac','2','-ar','48000','mix.wav']
subprocess.run(args,check=True)
print('cues',len(c))
