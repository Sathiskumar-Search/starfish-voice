"""Free face restore with GFPGAN v1.4 (CPU), run after Wav2Lip to give the soft generated mouth
real detail again. Faces are found with OpenCV YuNet, landmarks are smoothed over time so the
crop does not jitter, each face is aligned to the FFHQ 512 template, restored, and pasted back
through a feathered oval mask. The audio of the input is kept.
usage: python restore_face.py <arch_dir> <weights.pth> <yunet.onnx> <in.mp4> <out.mp4> [weight]
Set MODEL=codeformer (weights codeformer.pth) to use CodeFormer instead; CF_W is its fidelity
(0 = most detail, 1 = closest to the input), default 0.5. CodeFormer rebuilds a very soft
Wav2Lip mouth much better than GFPGAN."""
import os
import subprocess, sys
import cv2, numpy as np, torch

arch, ckpt, yunet, src, out = sys.argv[1:6]
WEIGHT = float(sys.argv[6]) if len(sys.argv) > 6 else 0.8
sys.path.insert(0, arch)
MODEL = os.environ.get("MODEL", "gfpgan")
CF_W = float(os.environ.get("CF_W", "0.5"))

T512 = np.array([[192.98138, 239.94708], [318.90277, 240.1936], [256.63416, 314.01935],
                 [201.26117, 371.41043], [313.08905, 371.15118]], np.float32)

cap = cv2.VideoCapture(src)
fps = cap.get(cv2.CAP_PROP_FPS)
W, H = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

# ---- pass 1: landmarks per frame (detect on a half-size copy, it is plenty) ----
det = cv2.FaceDetectorYN.create(yunet, "", (W // 2, H // 2), 0.6, 0.3, 5)
L, last = [], None
while True:
    ok, f = cap.read()
    if not ok:
        break
    _, faces = det.detect(cv2.resize(f, (W // 2, H // 2)))
    if faces is not None and len(faces):
        fc = max(faces, key=lambda r: r[2] * r[3])
        p = fc[4:14].reshape(5, 2) * 2
        eyes = p[:2][np.argsort(p[:2, 0])]          # image-left eye first
        mouth = p[3:5][np.argsort(p[3:5, 0])]
        last = np.vstack([eyes, p[2:3], mouth]).astype(np.float32)
    L.append(last)
first = next(x for x in L if x is not None)
L = np.array([first if x is None else x for x in L])
k = 3
Ls = np.array([L[max(0, i - k):i + k + 1].mean(0) for i in range(len(L))])
print("landmarks", len(Ls), "frames", flush=True)

# ---- model ----
if MODEL == "codeformer":
    from codeformer_arch import CodeFormer
    net = CodeFormer(dim_embd=512, codebook_size=1024, n_head=8, n_layers=9,
                     connect_list=["32", "64", "128", "256"])
    net.load_state_dict(torch.load(ckpt, map_location="cpu", weights_only=True)["params_ema"])
else:
    from gfpganv1_clean_arch import GFPGANv1Clean
    net = GFPGANv1Clean(out_size=512, num_style_feat=512, channel_multiplier=2, decoder_load_path=None,
                        fix_decoder=False, num_mlp=8, input_is_latent=True, different_w=True, narrow=1,
                        sft_half=True)
    sd = torch.load(ckpt, map_location="cpu", weights_only=True)
    net.load_state_dict(sd.get("params_ema", sd), strict=True)
net.eval()
torch.set_num_threads(4)

# oval mask in template space, feathered
m512 = np.zeros((512, 512), np.float32)
cv2.ellipse(m512, (256, 290), (165, 215), 0, 0, 360, 1, -1)
m512 = cv2.GaussianBlur(m512, (0, 0), 18)

# ---- pass 2: restore ----
cap = cv2.VideoCapture(src)
enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24",
                        "-s", f"{W}x{H}", "-r", str(fps), "-i", "-", "-i", src, "-map", "0:v", "-map", "1:a?",
                        "-c:v", "libx264", "-crf", "13", "-preset", "slow", "-pix_fmt", "yuv420p",
                        "-c:a", "copy", "-shortest", out], stdin=subprocess.PIPE)
for i in range(len(Ls)):
    ok, f = cap.read()
    if not ok:
        break
    M, _ = cv2.estimateAffinePartial2D(Ls[i], T512, method=cv2.LMEDS)
    crop = cv2.warpAffine(f, M, (512, 512), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    x = torch.from_numpy(crop[:, :, ::-1].copy().transpose(2, 0, 1)).float()[None] / 255.0
    x = (x - 0.5) / 0.5
    with torch.no_grad():
        y = net(x, w=CF_W, adain=True)[0] if MODEL == "codeformer" else net(x, return_rgb=False)[0]
    y = ((y.clamp(-1, 1)[0].numpy().transpose(1, 2, 0)[:, :, ::-1] + 1) * 127.5).astype(np.float32)
    y = WEIGHT * y + (1 - WEIGHT) * crop.astype(np.float32)
    Mi = cv2.invertAffineTransform(M)
    back = cv2.warpAffine(y, Mi, (W, H), flags=cv2.INTER_LANCZOS4)
    mk = cv2.warpAffine(m512, Mi, (W, H), flags=cv2.INTER_LINEAR)[..., None]
    f = (back * mk + f.astype(np.float32) * (1 - mk)).clip(0, 255).astype(np.uint8)
    enc.stdin.write(f.tobytes())
    if i % 25 == 0:
        print("restored", i, "/", n, flush=True)
enc.stdin.close()
enc.wait()
print("wrote", out)
