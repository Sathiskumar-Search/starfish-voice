"""Free video upscale with Real-ESRGAN (realesr-general-x4v3, the compact SRVGG model), CPU.
Each frame is upscaled x4 and resized to the target size with Lanczos. Audio is dropped.
usage: python upscale.py <weights.pth> <in.mp4> <out.mp4> [W H]"""
import subprocess, sys
import cv2, numpy as np, torch
from torch import nn
from torch.nn import functional as F


class SRVGGNetCompact(nn.Module):
    def __init__(self, num_in_ch=3, num_out_ch=3, num_feat=64, num_conv=32, upscale=4):
        super().__init__()
        self.upscale = upscale
        body = [nn.Conv2d(num_in_ch, num_feat, 3, 1, 1), nn.PReLU(num_parameters=num_feat)]
        for _ in range(num_conv):
            body += [nn.Conv2d(num_feat, num_feat, 3, 1, 1), nn.PReLU(num_parameters=num_feat)]
        body += [nn.Conv2d(num_feat, num_out_ch * upscale * upscale, 3, 1, 1)]
        self.body = nn.ModuleList(body)
        self.upsampler = nn.PixelShuffle(upscale)

    def forward(self, x):
        out = x
        for m in self.body:
            out = m(out)
        out = self.upsampler(out)
        return out + F.interpolate(x, scale_factor=self.upscale, mode="nearest")


w, src, out = sys.argv[1:4]
TW, TH = (int(sys.argv[4]), int(sys.argv[5])) if len(sys.argv) > 5 else (1080, 1920)
sd = torch.load(w, map_location="cpu", weights_only=True)
sd = sd.get("params_ema", sd.get("params", sd))
net = SRVGGNetCompact()
net.load_state_dict(sd)
net.eval()
torch.set_num_threads(4)

cap = cv2.VideoCapture(src)
fps = cap.get(cv2.CAP_PROP_FPS)
n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24",
                        "-s", f"{TW}x{TH}", "-r", str(fps), "-i", "-", "-c:v", "libx264", "-crf", "12",
                        "-preset", "slow", "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE)
i = 0
while True:
    ok, f = cap.read()
    if not ok:
        break
    x = torch.from_numpy(f[:, :, ::-1].copy().transpose(2, 0, 1)).float()[None] / 255.0
    with torch.no_grad():
        y = net(x).clamp(0, 1)[0].numpy().transpose(1, 2, 0)[:, :, ::-1] * 255.0
    y = cv2.resize(y.round().astype(np.uint8), (TW, TH), interpolation=cv2.INTER_LANCZOS4)
    enc.stdin.write(y.tobytes())
    i += 1
    if i % 24 == 0:
        print("frame", i, "/", n, flush=True)
enc.stdin.close()
enc.wait()
print("wrote", out)
