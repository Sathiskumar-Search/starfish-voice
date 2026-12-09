import subprocess
A={'W':None,'M':(760,1351,120,300),'C':(560,996,220,420)}
segs=[(0,2.29,'M'),(2.29,7.44,'W'),(7.44,8.28,'C'),(8.28,10.6,'W'),(10.6,14.1,'W'),(14.1,16.0,'C'),
      (16.0,22.5,'W'),(22.5,24.25,'W'),(24.25,26.0,'C'),(26.0,35.8,'W'),(35.8,37.7,'M'),(37.7,39.2,'C'),(39.2,42.68,'W')]
# merge consecutive same-angle segments
m=[]
for s in segs:
    if m and m[-1][2]==s[2]: m[-1]=(m[-1][0],s[1],s[2])
    else: m.append(s)
fc=[f"[0:v]split={len(m)}"+''.join(f'[s{i}]' for i in range(len(m)))]
for i,(a,b,k) in enumerate(m):
    f=f"[s{i}]trim=start={a}:end={b},setpts=PTS-STARTPTS"
    if A[k]:
        w,h,x,y=A[k]; f+=f",crop={w}:{h}:{x}:{y},scale=1080:1920:flags=lanczos,unsharp=5:5:0.6:5:5:0"
    fc.append(f+f"[v{i}]")
fc.append(''.join(f'[v{i}]' for i in range(len(m)))+f"concat=n={len(m)}:v=1:a=0,tpad=stop_mode=clone:stop_duration=0.5,fps=25,format=yuv420p[out]")
cmd=['ffmpeg','-nostdin','-v','error','-y','-i','avatar.mp4','-filter_complex',';'.join(fc),'-map','[out]','-t','43.0',
     '-c:v','libx264','-preset','medium','-crf','14','-g','6','-keyint_min','6','avatar_angles.mp4']
subprocess.run(cmd,check=True); print(m)
