"""Free lip sync with Wav2Lip (GAN checkpoint), CPU.
Builds a base video of the voice length from the avatar clips (ping-pong loop, audio dropped),
finds the face per frame (OpenCV Haar, smoothed), runs Wav2Lip on the 96x96 face crop and pastes
the lower face back with a feathered mask.
usage: python lipsync.py <wav2lip_src_dir> <ckpt.pth> <voice.wav> <out.mp4> <clip1.mp4> [clip2.mp4 ...]"""
import os, subprocess, sys
import cv2, numpy as np, soundfile as sf, torch, librosa
from scipy.signal import lfilter

src, ckpt, voice, out = sys.argv[1:5]
clips = sys.argv[5:]
sys.path.insert(0, src)
from models import Wav2Lip  # noqa: E402

FPS, IMG = 25, 96

# ---------- audio -> mel (Wav2Lip hparams) ----------
wav, sr = sf.read(voice, dtype="float32")
if wav.ndim > 1:
    wav = wav.mean(1)
wav = librosa.resample(wav, orig_sr=sr, target_sr=16000)
pre = lfilter([1, -0.97], [1], wav)
S = np.abs(librosa.stft(y=pre, n_fft=800, hop_length=200, win_length=800))
mel = np.dot(librosa.filters.mel(sr=16000, n_fft=800, n_mels=80, fmin=55, fmax=7600), S)
mel = 20 * np.log10(np.maximum(1e-5, mel)) - 20
mel = np.clip((2 * 4) * ((mel + 100) / 100) - 4, -4, 4)
dur = len(wav) / 16000
n_frames = int(np.ceil(dur * FPS))
mel_chunks = []
step = 80.0 / FPS
for i in range(n_frames):
    s = int(i * step)
    if s + 16 > mel.shape[1]:
        mel_chunks.append(mel[:, -16:])
    else:
        mel_chunks.append(mel[:, s:s + 16])
print("audio", round(dur, 2), "s ->", n_frames, "frames", flush=True)

# ---------- base frames: ping-pong loop of the clips at 25 fps ----------
def read(p):
    cap = cv2.VideoCapture(p)
    fps = cap.get(cv2.CAP_PROP_FPS) or 24
    fr = []
    while True:
        ok, f = cap.read()
        if not ok:
            break
        fr.append(f)
    idx = np.round(np.arange(0, len(fr) / fps, 1 / FPS) * fps).astype(int)
    return [fr[min(i, len(fr) - 1)] for i in idx]

seq = []
for c in clips:
    f = read(c)
    seq += f + f[::-1]
frames = [seq[i % len(seq)] for i in range(n_frames)]
H, W = frames[0].shape[:2]

# ---------- face boxes ----------
casc = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
boxes = []
last = None
for f in frames:
    g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
    d = casc.detectMultiScale(g, 1.1, 5, minSize=(30, 30))
    if len(d):
        x, y, w, h = max(d, key=lambda r: r[2] * r[3])
        last = np.array([x, y, x + w, y + h], float)
    boxes.append(last)
first = next(b for b in boxes if b is not None)
boxes = [first if b is None else b for b in boxes]
B = np.array(boxes)
k = 7  # temporal smoothing
B = np.array([B[max(0, i - k):i + k + 1].mean(0) for i in range(len(B))])
print("face box mean", B.mean(0).round(1), flush=True)

# ---------- model ----------
sd = torch.load(ckpt, map_location="cpu", weights_only=True)
sd = sd.get("state_dict", sd)
model = Wav2Lip()
model.load_state_dict({k.replace("module.", ""): v for k, v in sd.items()})
model.eval()
torch.set_num_threads(os.cpu_count() or 4)

# identity reference: a closed-mouth frame (the last frame of the first clip, where the avatar
# is quiet), so the generated mouth does not copy the Flow clip's own open-mouth speech
REF = None
if os.environ.get("REF_LAST", "1") == "1":
    rf = read(clips[0])[-1]
    g = cv2.cvtColor(rf, cv2.COLOR_BGR2GRAY)
    d = casc.detectMultiScale(g, 1.1, 5, minSize=(30, 30))
    if len(d):
        x, y, w, h = max(d, key=lambda r: r[2] * r[3])
        REF = cv2.resize(rf[y:int(min(H, y + h * 1.10)), x:x + w], (IMG, IMG)).astype(np.float32)

tmp = out + ".noaudio.mp4"
vw = cv2.VideoWriter(tmp, cv2.VideoWriter_fourcc(*"mp4v"), FPS, (W, H))
BS = 32
for b0 in range(0, n_frames, BS):
    idxs = range(b0, min(n_frames, b0 + BS))
    crops, coords = [], []
    for i in idxs:
        x1, y1, x2, y2 = B[i]
        # Wav2Lip default padding: extend the box down to include the chin
        h = y2 - y1
        x1, x2 = int(max(0, x1)), int(min(W, x2))
        y1, y2 = int(max(0, y1)), int(min(H, y2 + 0.10 * h))
        coords.append((x1, y1, x2, y2))
        crops.append(cv2.resize(frames[i][y1:y2, x1:x2], (IMG, IMG)))
    crops = np.array(crops, np.float32)
    masked = crops.copy(); masked[:, IMG // 2:] = 0
    refs = np.repeat(REF[None], len(crops), 0) if REF is not None else crops
    x = torch.from_numpy(np.concatenate([masked, refs], 3).transpose(0, 3, 1, 2) / 255.0).float()
    m = torch.from_numpy(np.array([mel_chunks[i] for i in idxs])[:, None]).float()
    with torch.no_grad():
        pred = model(m, x).numpy().transpose(0, 2, 3, 1) * 255.0
    for j, i in enumerate(idxs):
        x1, y1, x2, y2 = coords[j]
        f = frames[i].copy()
        p = cv2.resize(pred[j].astype(np.uint8), (x2 - x1, y2 - y1), interpolation=cv2.INTER_LANCZOS4).astype(np.float32)
        orig = f[y1:y2, x1:x2].astype(np.float32)
        lo = int((y2-y1)*0.55)
        for c in range(3):
            ps, os_ = p[lo:,:,c], orig[lo:,:,c]
            p[:,:,c] = (p[:,:,c]-ps.mean())/(ps.std()+1e-3)*os_.std()+os_.mean()
        bl = cv2.GaussianBlur(p, (0,0), 2.0); p = np.clip(p*1.8-bl*0.8, 0, 255)
        # feathered mask: lower ~55% of the box, soft edges
        mh, mw = y2 - y1, x2 - x1
        mask = np.zeros((mh, mw), np.float32)
        # kept well inside the box so the blur never reaches the box edge (no hard line on the neck)
        cv2.ellipse(mask, (mw // 2, int(mh * 0.71)), (int(mw * 0.24), int(mh * 0.15)), 0, 0, 360, 1, -1)
        mask = cv2.GaussianBlur(mask, (0, 0), max(2, mw * 0.05))
        edge = np.minimum.outer(np.minimum(np.arange(mh), np.arange(mh)[::-1]), np.minimum(np.arange(mw), np.arange(mw)[::-1]))
        mask = (mask * np.clip(edge / (0.08 * mw), 0, 1))[..., None]
        reg = f[y1:y2, x1:x2].astype(np.float32)
        f[y1:y2, x1:x2] = (p * mask + reg * (1 - mask)).astype(np.uint8)
        vw.write(f)
    print("frames", min(n_frames, b0 + BS), "/", n_frames, flush=True)
vw.release()
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", tmp, "-i", voice, "-map", "0:v", "-map", "1:a",
                "-c:v", "libx264", "-crf", "14", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
                "-shortest", out], check=True)
os.remove(tmp)
print("wrote", out)
