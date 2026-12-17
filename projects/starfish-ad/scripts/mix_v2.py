import subprocess, sys
cues=[(0.0,'whoosh',-15),(0.03,'pop',-20),(0.48,'tick',-18),(1.0,'boom',-9),(1.62,'pop',-12),
(2.12,'whoosh',-11),(2.29,'whir',-14),(2.72,'impact',-6),(3.3,'swipe',-14),(3.47,'whoosh',-14),
(3.72,'pop',-16),(3.29,'slot',-13),(4.41,'slot',-13),(5.61,'slot',-13),
(7.42,'swipe',-14),(7.5,'whoosh',-19),(8.13,'whoosh',-12),(8.32,'fill',-10),(9.0,'whir',-12),(9.5,'steam',-10),(9.5,'clunk',-15),(10.4,'whoosh',-15)]
cues+=[(10.76+i*0.06,'flip1',-17) for i in range(7)]
cues+=[(11.25+i*0.165,'tick',-19) for i in range(7)]
cues+=[(12.3,'ding',-14),(12.6,'swipe',-16),(12.7,'counter',-12),(13.38,'pop',-12),(13.88,'whoosh',-17),
(14.0,'riser',-14),(14.16,'typing',-14),(15.0,'typing',-15),(15.84,'glitch',-9),(16.0,'boom',-6),(16.0,'impact',-13),(16.35,'shimmer',-12),
(17.05,'whoosh',-12),(17.18,'swipe',-14)]
cues+=[(t-0.2,'flip1',-11) for t in (18.28,19.2,20.16,20.88)]
cues+=[(t-0.2,'swipe',-19) for t in (18.28,19.2,20.16,20.88)]
cues+=[(22.3,'whoosh',-16),(22.8,'swipe',-16),(23.02,'clunk',-9),(23.1,'shimmer',-14),
(24.23,'swipe',-16),(24.32,'pop',-18),(25.0,'tick',-14),
(25.81,'whoosh',-12),(26.05,'pop',-13),(27.15,'pop',-13),(28.05,'pop',-13),(28.85,'pop',-13),
(26.85,'whoosh',-21),(27.75,'whoosh',-21),(28.55,'whoosh',-21),(29.6,'ding',-13),
(30.42,'whoosh',-13),(30.62,'drop',-9),(30.72,'fill',-11),(32.0,'swipe',-16),(32.24,'zap',-6),(32.24,'impact',-15),
(33.42,'whoosh',-14),(33.6,'swipe',-15),(33.75,'swipe',-17),(34.85,'boom',-13),(35.7,'whoosh',-17),(35.92,'shimmer',-11),
(37.35,'whoosh',-16),(37.7,'swipe',-15),(37.75,'fill',-18),(38.2,'pop',-11),
(39.03,'whoosh',-14),(39.25,'swipe',-16),(39.9,'pop',-16),(40.95,'ding',-15),(42.3,'shimmer',-14)]
cues+=[(t-0.05,'tick',-17) for t in (39.36,39.44,39.52,39.62,39.91,40.2,40.49,40.78,41.23,41.5,41.77,42.04,42.31)]
args=['ffmpeg','-nostdin','-v','error','-y','-i','voice.wav','-i','music.wav']
fc=['[0:a]aresample=48000,loudnorm=I=-16:TP=-2:LRA=9,apad=whole_dur=43,asplit=2[vo][sc]','[1:a]aresample=48000,volume=-9dB[mu0]',
    '[mu0][sc]sidechaincompress=threshold=0.04:ratio=5:attack=20:release=350[mu]']
labels=['[vo]','[mu]']
for i,(t,n,g) in enumerate(cues):
    args+=['-i',f'sfx/{n}.mp3']; k=i+2; ms=int(t*1000)
    extra=',afade=t=out:st=1.0:d=0.4' if n=='washer' else ''
    fc.append(f'[{k}:a]aresample=48000,aformat=channel_layouts=stereo,volume={g}dB{extra},adelay={ms}|{ms}[x{i}]'); labels.append(f'[x{i}]')
fc.append(''.join(labels)+f'amix=inputs={len(labels)}:normalize=0:duration=longest,atrim=0:43,loudnorm=I=-14:TP=-1:LRA=11,aresample=48000[out]')
args+=['-filter_complex',';'.join(fc),'-map','[out]','-ac','2','-ar','48000','mix_v2.wav']
subprocess.run(args,check=True)
