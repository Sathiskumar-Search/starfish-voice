"""Join per-line wavs into one voice track (guide section 6 and 10):
trim lead/tail silence, shorten inner pauses > MAXP to KEEP, add HOLD after each line,
optional tempo, resample to 48 kHz. Writes voice.wav + lines.json.
usage: python build_voice.py <vo_dir> <n_lines> <out_dir> [tempo]"""
import json, os, sys, subprocess
import numpy as np, soundfile as sf
from scipy.signal import resample_poly

vo, n, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
tempo = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
SR, HOLD, MAXP, KEEP, LEAD = 48000, 0.2, 0.25, 0.10, 0.35


def speech_mask(x, sr, db=-38):
    win = int(sr * 0.02)
    e = np.array([np.sqrt(np.mean(x[i:i + win] ** 2) + 1e-12) for i in range(0, len(x), win)])
    thr = 10 ** (db / 20) * max(e.max(), 1e-6)
    return e > thr, win


parts, lines, t = [np.zeros(int(LEAD * SR), np.float32)], [], LEAD
for k in range(1, n + 1):
    x, sr = sf.read(os.path.join(vo, f"line{k}.wav"), dtype="float32")
    if x.ndim > 1:
        x = x.mean(1)
    x = resample_poly(x, SR, sr).astype(np.float32)
    if tempo != 1.0:
        tmp_in, tmp_out = f"/tmp/_v{k}.wav", f"/tmp/_v{k}t.wav"
        sf.write(tmp_in, x, SR)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", tmp_in, "-af", f"atempo={tempo}", tmp_out], check=True)
        x, _ = sf.read(tmp_out, dtype="float32")
    m, win = speech_mask(x, SR)
    idx = np.where(m)[0]
    a, b = max(0, idx[0] * win - int(0.02 * SR)), min(len(x), (idx[-1] + 1) * win + int(0.06 * SR))
    x, m = x[a:b], m[a // win:(b + win - 1) // win]
    # shorten long inner pauses
    keep, i, segs = [], 0, []
    while i < len(m):
        j = i
        while j < len(m) and m[j] == m[i]:
            j += 1
        segs.append((m[i], i * win, min(len(x), j * win)))
        i = j
    for sp, s0, s1 in segs:
        if not sp and (s1 - s0) / SR > MAXP:
            h = int(KEEP * SR / 2)
            keep.append(x[s0:s0 + h]); keep.append(x[s1 - h:s1])
        else:
            keep.append(x[s0:s1])
    y = np.concatenate(keep)
    fade = int(0.01 * SR)
    y[:fade] *= np.linspace(0, 1, fade); y[-fade:] *= np.linspace(1, 0, fade)
    lines.append(dict(k=k, start=round(t, 3), end=round(t + len(y) / SR, 3)))
    parts += [y, np.zeros(int(HOLD * SR), np.float32)]
    t += len(y) / SR + HOLD
track = np.concatenate(parts)
track = track / (np.abs(track).max() + 1e-9) * 0.89
os.makedirs(out, exist_ok=True)
sf.write(os.path.join(out, "voice_raw.wav"), track, SR)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", os.path.join(out, "voice_raw.wav"),
                "-af", "loudnorm=I=-15:TP=-1.5:LRA=11", "-ar", str(SR), "-ac", "1",
                os.path.join(out, "voice.wav")], check=True)
json.dump(dict(total=round(t, 3), lines=lines), open(os.path.join(out, "lines.json"), "w"), indent=1)
print("total", round(t, 2), "s")
for l in lines:
    print(l)
