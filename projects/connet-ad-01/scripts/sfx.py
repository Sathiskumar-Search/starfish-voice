"""Synthesised SFX bus (guide section 11), 48 kHz stereo, numpy only, then mix with the voice (section 12).
usage: python sfx.py <cues.json> <voice.wav> <out_dir>
cues.json: [{"t": seconds, "s": "whoosh", "g": gain}, ...]"""
import json, os, subprocess, sys
import numpy as np, soundfile as sf

SR = 48000
R = np.random.default_rng(11)


def env(n, a=0.005, d=0.2):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)


def noise(n):
    return R.standard_normal(n)


def bp(x, lo, hi):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    X[(f < lo) | (f > hi)] = 0
    return np.fft.irfft(X, len(x))


def sweep(f0, f1, dur):
    n = int(dur * SR); f = np.geomspace(f0, f1, n)
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def s_glitch():
    n = int(0.35 * SR); x = np.zeros(n)
    for i in range(0, n, int(0.025 * SR)):
        seg = min(int(0.02 * SR), n - i)
        x[i:i + seg] = (np.sign(np.sin(2 * np.pi * R.integers(200, 2000) * np.arange(seg) / SR)) * R.random()
                        + 0.5 * noise(seg))
    return x * env(n, 0.001, 0.25) * 0.6


def s_whoosh(dur=0.6, lo=300, hi=4000):
    n = int(dur * SR); x = bp(noise(n), lo, hi)
    w = np.sin(np.pi * np.arange(n) / n) ** 2
    return x / (np.abs(x).max() + 1e-9) * w * 0.7


def s_pop():
    n = int(0.12 * SR); return sweep(900, 300, 0.12) * env(n, 0.001, 0.03) * 0.8


def s_uiclick():
    n = int(0.05 * SR); return (sweep(2500, 1800, 0.05) + 0.3 * noise(n)) * env(n, 0.0005, 0.01) * 0.7


def s_impact():
    n = int(0.9 * SR); x = sweep(120, 38, 0.9) * env(n, 0.002, 0.35) + bp(noise(n), 60, 900) * env(n, 0.001, 0.06)
    return x / np.abs(x).max() * 0.9


def s_subdrop():
    n = int(1.2 * SR); return sweep(90, 30, 1.2) * env(n, 0.01, 0.6) * 0.9


def s_rollcount(dur=1.2):
    n = int(dur * SR); x = np.zeros(n + int(0.5 * SR))
    ticks = np.geomspace(0.05, 0.018, 40).cumsum(); ticks = ticks[ticks < dur] * (dur / ticks[-1] if ticks[-1] > dur else 1)
    for k, t in enumerate(ticks):
        i = int(t * SR); m = int(0.015 * SR); f = 900 + 1400 * k / max(1, len(ticks))
        x[i:i + m] += np.sin(2 * np.pi * f * np.arange(m) / SR) * env(m, 0.0005, 0.005) * 0.4
    i = int(dur * SR); m = int(0.45 * SR)
    x[i:i + m] += (np.sin(2 * np.pi * 1760 * np.arange(m) / SR) + 0.5 * np.sin(2 * np.pi * 2640 * np.arange(m) / SR)) * env(m, 0.001, 0.15) * 0.5
    return x


def s_shutter():
    n = int(0.12 * SR); x = bp(noise(n), 1500, 8000) * (env(n, 0.0005, 0.01) + np.roll(env(n, 0.0005, 0.012), int(0.05 * SR)))
    return x / np.abs(x).max() * 0.6


def s_success():
    n = int(0.8 * SR); t = np.arange(n) / SR
    x = sum(np.sin(2 * np.pi * f * t) * env(n, 0.002 + 0.06 * k, 0.35) for k, f in enumerate([523, 659, 784, 1046]))
    return x / np.abs(x).max() * 0.6


def s_cardpop():
    n = int(0.25 * SR); return (sweep(300, 1200, 0.25) * 0.5 + bp(noise(n), 800, 5000) * 0.4) * env(n, 0.002, 0.06)


SOUNDS = dict(glitch=s_glitch, whoosh=lambda: s_whoosh(0.6), slowwhoosh=lambda: s_whoosh(1.1, 200, 2000),
              swish=lambda: s_whoosh(0.3, 800, 7000), pop=s_pop, uiclick=s_uiclick, impact=s_impact,
              subdrop=s_subdrop, rollcount=s_rollcount, shutter=s_shutter, success=s_success,
              cardpop=s_cardpop, notif=lambda: s_pop() + np.pad(s_pop(), (int(0.08 * SR), 0))[:int(0.12 * SR)])

cues = json.load(open(sys.argv[1])); vpath, out = sys.argv[2], sys.argv[3]
v, vsr = sf.read(vpath, dtype="float32")
total = len(v) / vsr + 0.5
bus = np.zeros((int(total * SR), 2), np.float32)
last = {}
for c in sorted(cues, key=lambda c: c["t"]):
    if c["s"] in last and c["t"] - last[c["s"]] < 0.2:
        continue  # same sound within 0.2 s is dropped
    last[c["s"]] = c["t"]
    x = SOUNDS[c["s"]]().astype(np.float32) * c.get("g", 1.0)
    i = int(c["t"] * SR); j = min(len(bus), i + len(x))
    pan = c.get("pan", 0.0)
    bus[i:j, 0] += x[:j - i] * (1 - max(0, pan)); bus[i:j, 1] += x[:j - i] * (1 + min(0, pan))
os.makedirs(out, exist_ok=True)
sf.write(os.path.join(out, "sfx_raw.wav"), bus, SR)
r = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
r("-i", os.path.join(out, "sfx_raw.wav"), "-af", "loudnorm=I=-29:TP=-6", "-ar", str(SR), os.path.join(out, "sfx.wav"))
r("-i", vpath, "-af", "loudnorm=I=-15:TP=-1.5", "-ar", str(SR), "-ac", "2", os.path.join(out, "voice48.wav"))
r("-i", os.path.join(out, "voice48.wav"), "-i", os.path.join(out, "sfx.wav"), "-filter_complex",
  "[0][1]amix=inputs=2:normalize=0:duration=longest,volume=1.5dB,alimiter=limit=0.8", "-ar", str(SR),
  os.path.join(out, "mix.wav"))
print("cues used", len(last), "mixed ->", os.path.join(out, "mix.wav"))
