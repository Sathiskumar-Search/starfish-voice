# White-background key with hole fill and white-spill unmix -> raw RGBA to ffmpeg (ffv1)
import numpy as np, subprocess, sys
from scipy import ndimage
W,H=1080,1920
src=sys.argv[1]; out=sys.argv[2]
dec=subprocess.Popen(['ffmpeg','-nostdin','-v','error','-i',src,'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
enc=subprocess.Popen(['ffmpeg','-nostdin','-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',f'{W}x{H}','-r','25','-i','-','-c:v','ffv1','-pix_fmt','rgba',out],stdin=subprocess.PIPE)
bg=np.array([252.5,252.5,252.5])
n=0
while True:
    b=dec.stdout.read(W*H*3)
    if len(b)<W*H*3: break
    f=np.frombuffer(b,np.uint8).reshape(H,W,3).astype(np.float32)
    d=np.abs(f-bg).sum(2)
    soft=np.clip((d-7)/22,0,1)
    hard=d>16
    hard=ndimage.binary_opening(hard,iterations=1)
    lab,nl=ndimage.label(hard)
    if nl>1:
        sizes=ndimage.sum(hard,lab,range(1,nl+1)); keep=np.isin(lab,1+np.where(sizes>5000)[0]); hard=keep
    filled=ndimage.binary_fill_holes(hard)
    core=ndimage.binary_erosion(filled,iterations=3)
    a=np.maximum(soft*ndimage.binary_dilation(filled,iterations=2),core.astype(np.float32))
    a=ndimage.gaussian_filter(a,0.7)
    a=np.clip(a,0,1)
    # unmix white spill
    am=np.maximum(a,1e-3)[...,None]
    c=(f-(1-am)*255.0)/am
    c=np.where(a[...,None]>0.02,np.clip(c,0,255),0)
    rgba=np.dstack([c,a*255]).astype(np.uint8)
    enc.stdin.write(rgba.tobytes()); n+=1
enc.stdin.close(); enc.wait(); print('frames',n)
