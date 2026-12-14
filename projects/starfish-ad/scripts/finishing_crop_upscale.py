import sys, torch, torch.nn as nn, numpy as np
from PIL import Image, ImageFilter
class SRVGG(nn.Module):
    def __init__(s, ni=3, no=3, nf=64, nc=32, up=4):
        super().__init__(); s.up=up; b=[nn.Conv2d(ni,nf,3,1,1), nn.PReLU(nf)]
        for _ in range(nc): b += [nn.Conv2d(nf,nf,3,1,1), nn.PReLU(nf)]
        b += [nn.Conv2d(nf, no*up*up,3,1,1)]; s.body=nn.ModuleList(b); s.ps=nn.PixelShuffle(up)
    def forward(s,x):
        o=x
        for m in s.body: o=m(o)
        return s.ps(o)+nn.functional.interpolate(x,scale_factor=s.up,mode='nearest')
src, model, out = sys.argv[1:4]
net=SRVGG(); sd=torch.load(model,map_location='cpu'); sd=sd.get('params',sd); net.load_state_dict(sd); net.eval()
im=Image.open(src).convert('RGB')
crops={ # original 554px coords (l,t,r,b)
 'hero':(288,98,538,328),'curved':(20,356,113,466),'flat':(119,356,224,466),
 'collar':(228,356,325,466),'body':(328,356,426,466),'leg':(430,356,524,466)}
for k,(l,t,r,b) in crops.items():
    c=np.asarray(im.crop((l,t,r,b))).astype(np.float32)/255
    x=torch.from_numpy(c).permute(2,0,1)[None]
    with torch.no_grad(): y=net(x).clamp(0,1)[0].permute(1,2,0).numpy()
    o=Image.fromarray((y*255).round().astype(np.uint8)).filter(ImageFilter.UnsharpMask(1.2,60,2))
    o.save(f'{out}/{k}.png'); print(k,o.size)
