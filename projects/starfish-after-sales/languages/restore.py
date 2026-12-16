"""GFPGAN v1.4 restore of the mouth area of a lip-synced video. usage: restore.py in.mp4 audio.wav out.mp4"""
import sys, os, subprocess, cv2, numpy as np, torch
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'g'))
from gfpganv1_clean_arch import GFPGANv1Clean
import mediapipe as mp
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision
inp, aud, out = sys.argv[1:4]
torch.set_num_threads(4)
m=GFPGANv1Clean(out_size=512,num_style_feat=512,channel_multiplier=2,decoder_load_path=None,fix_decoder=False,num_mlp=8,input_is_latent=True,different_w=True,narrow=1,sft_half=True)
sd=torch.load(os.path.dirname(os.path.abspath(__file__))+'/../models/GFPGANv1.4.pth',map_location='cpu',weights_only=True)
m.load_state_dict(sd['params_ema']); m.eval()
lm=vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=mpt.BaseOptions(model_asset_path=os.path.dirname(os.path.abspath(__file__))+'/face_landmarker.task'),num_faces=1))
T=np.array([[192.98138,239.94708],[318.90277,240.1936],[256.63416,314.01935],[201.26117,371.41043],[313.08905,371.15118]],np.float32)
mask512=np.zeros((512,512),np.float32)
cv2.ellipse(mask512,(256,380),(118,80),0,0,360,1,-1)
mask512=cv2.GaussianBlur(mask512,(0,0),18)
cap=cv2.VideoCapture(inp); fps=cap.get(cv2.CAP_PROP_FPS)
W=int(cap.get(3)); H=int(cap.get(4))
tmp=out+'.nv.mp4'; vw=cv2.VideoWriter(tmp,cv2.VideoWriter_fourcc(*'mp4v'),fps,(W,H))
prevA=None; n=0
while True:
    ok,f=cap.read()
    if not ok: break
    r=lm.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=cv2.cvtColor(f,cv2.COLOR_BGR2RGB)))
    if r.face_landmarks:
        L=r.face_landmarks[0]; P=lambda i: np.array([L[i].x*W,L[i].y*H])
        pts=np.array([(P(33)+P(133))/2,(P(362)+P(263))/2,P(1),P(61),P(291)],np.float32)
        A,_=cv2.estimateAffinePartial2D(pts,T,method=cv2.LMEDS)
        if prevA is not None: A=0.6*A+0.4*prevA
        prevA=A
    A=prevA
    if A is not None:
        face=cv2.warpAffine(f,A,(512,512),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
        x=torch.from_numpy(cv2.cvtColor(face,cv2.COLOR_BGR2RGB).transpose(2,0,1)/255.).float().unsqueeze(0)
        x=(x-0.5)/0.5
        with torch.no_grad(): y=m(x,return_rgb=False,weight=0.5)[0]
        y=((y.squeeze(0).clamp(-1,1)+1)/2*255).numpy().transpose(1,2,0)
        y=cv2.cvtColor(y.astype(np.uint8),cv2.COLOR_RGB2BGR)
        Ai=cv2.invertAffineTransform(A)
        back=cv2.warpAffine(y,Ai,(W,H),flags=cv2.INTER_LANCZOS4)
        mk=cv2.warpAffine(mask512,Ai,(W,H))[...,None]
        f=(back.astype(np.float32)*mk+f.astype(np.float32)*(1-mk)).astype(np.uint8)
    vw.write(f); n+=1
    if n%50==0: print('frame',n,flush=True)
vw.release()
subprocess.run(['ffmpeg','-v','error','-y','-i',tmp,'-i',aud,'-map','0:v','-map','1:a','-c:v','libx264','-crf','14','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-shortest',out],check=True)
os.remove(tmp); print('wrote',out)
