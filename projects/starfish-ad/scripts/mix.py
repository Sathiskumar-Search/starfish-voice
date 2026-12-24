import subprocess, sys
cues=[(0.0,'whoosh',-15),(0.75,'swipe',-17),(2.25,'whoosh',-11),(2.29,'washer',-17),(2.64,'impact',-6),
(3.6,'swipe',-12),(4.9,'swipe',-12),(6.1,'swipe',-12),(7.42,'whoosh',-17),
(8.28,'clunk',-10),(8.96,'pop',-11),(9.48,'steam',-10),(10.58,'whoosh',-17)]
cues+=[(11.2+i*0.16,'tick',-21) for i in range(7)]
cues+=[(12.75,'counter',-12),(14.1,'riser',-12),(16.06,'impact',-5),(16.32,'shimmer',-11),(17.0,'whoosh',-12),
(18.12,'swipe',-14),(19.04,'swipe',-14),(20.0,'swipe',-14),(20.72,'swipe',-14),(22.48,'whoosh',-17)]
cues+=[(22.62+i*0.1,'pop',-18) for i in range(5)]
cues+=[(24.23,'swipe',-18),(25.88,'whoosh',-12),(26.0,'pop',-14),(27.1,'pop',-14),(27.98,'pop',-14),(28.8,'pop',-14),
(30.58,'whoosh',-14),(30.72,'drop',-7),(32.24,'pop',-12),(33.4,'whoosh',-12),(34.53,'swipe',-14),
(35.78,'whoosh',-17),(35.9,'shimmer',-12),(37.72,'swipe',-16),(39.18,'whoosh',-16),(39.28,'pop',-10)]
args=['ffmpeg','-nostdin','-v','error','-y','-i','voice.wav','-i','music.wav']
fc=['[0:a]aresample=48000,loudnorm=I=-16:TP=-2:LRA=9,apad=whole_dur=43,asplit=2[vo][sc]','[1:a]aresample=48000,volume=-9dB[mu0]',
    '[mu0][sc]sidechaincompress=threshold=0.04:ratio=5:attack=20:release=350[mu]']
labels=['[vo]','[mu]']
for i,(t,n,g) in enumerate(cues):
    args+=['-i',f'sfx/{n}.mp3']; k=i+2; ms=int(t*1000)
    extra=',afade=t=out:st=1.0:d=0.4' if n=='washer' else ''
    fc.append(f'[{k}:a]aresample=48000,aformat=channel_layouts=stereo,volume={g}dB{extra},adelay={ms}|{ms}[x{i}]'); labels.append(f'[x{i}]')
fc.append(''.join(labels)+f'amix=inputs={len(labels)}:normalize=0:duration=longest,atrim=0:43,loudnorm=I=-14:TP=-1:LRA=11,aresample=48000[out]')
args+=['-filter_complex',';'.join(fc),'-map','[out]','-ac','2','-ar','48000','mix.wav']
subprocess.run(args,check=True)
