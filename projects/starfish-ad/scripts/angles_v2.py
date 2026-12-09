import subprocess
A={'W':None,'M':(760,1351,120,300),'C':(560,996,220,420)}
segs=[(0,2.29,'M'),(2.29,7.44,'W'),(7.44,8.28,'C'),(8.28,12.6,'W'),(12.6,14.1,'M'),(14.1,16.0,'C'),
      (16.0,24.25,'W'),(24.25,26.0,'C'),(26.0,33.42,'W'),(33.42,37.7,'M'),(37.7,39.2,'C'),(39.2,42.68,'W')]
fc=[f"[0:v]lutrgb=a='clip((val-30)*1.14,0,255)',split={len(segs)}"+''.join(f'[s{i}]' for i in range(len(segs)))]
for i,(a,b,k) in enumerate(segs):
    f=f"[s{i}]trim=start={a}:end={b},setpts=PTS-STARTPTS"
    if A[k]:
        w,h,x,y=A[k]; f+=f",crop={w}:{h}:{x}:{y},scale=1080:1920:flags=lanczos"
    fc.append(f+f"[v{i}]")
fc.append(''.join(f'[v{i}]' for i in range(len(segs)))+f"concat=n={len(segs)}:v=1:a=0,tpad=stop_mode=clone:stop_duration=0.5,fps=25,format=yuva420p[out]")
subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-i','avatar_key.mkv','-filter_complex',';'.join(fc),'-map','[out]','-t','43.0',
  '-c:v','libvpx-vp9','-pix_fmt','yuva420p','-b:v','10M','-crf','18','-deadline','good','-cpu-used','4','-row-mt','1','-g','6','-auto-alt-ref','0','avatar_v2.webm'],check=True)
