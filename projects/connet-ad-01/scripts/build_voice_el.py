"""Cut an ElevenLabs voice-over into lines using its word timings, then
re-time it the guide's way: 0.35 s lead, 0.2 s hold after every line,
-15 LUFS, 48 kHz. Writes voice.wav and lines.json.

usage: build_voice_el.py <voice.mp3> <lines.json(line word-ends)> <out_dir>
lines arg: JSON list of [start, end] seconds per line (from the word timings).
"""
import json, subprocess, sys, os
import numpy as np
import soundfile as sf

src, spans_path, out = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
SR, LEAD, HOLD, PRE, POST = 48000, 0.35, 0.20, 0.04, 0.10

raw = os.path.join(out, "el_48k.wav")
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", src, "-ac", "1", "-ar", str(SR), raw], check=True)
a, _ = sf.read(raw, dtype="float32")
spans = json.load(open(spans_path))

parts, lines, t = [np.zeros(int(LEAD * SR), np.float32)], [], LEAD
for i, (s, e) in enumerate(spans):
    lo = s - PRE if i == 0 else max(s - PRE, (spans[i - 1][1] + s) / 2)
    hi = e + POST if i == len(spans) - 1 else min(e + POST, (e + spans[i + 1][0]) / 2)
    seg = a[int(max(lo, 0) * SR):int(min(hi, len(a) / SR) * SR)].copy()
    f = int(0.008 * SR)  # short fades so cuts never click
    seg[:f] *= np.linspace(0, 1, f); seg[-f:] *= np.linspace(1, 0, f)
    lines.append({"k": i + 1, "start": round(t + (s - lo), 2), "end": round(t + (e - lo), 2)})
    parts += [seg, np.zeros(int(HOLD * SR), np.float32)]
    t += len(seg) / SR + HOLD

joined = os.path.join(out, "voice_joined.wav")
sf.write(joined, np.concatenate(parts), SR)
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", joined, "-af",
                "loudnorm=I=-15:TP=-1.5:LRA=11", "-ar", str(SR), os.path.join(out, "voice.wav")], check=True)
total = round(t, 2)
json.dump({"total": total, "lines": lines}, open(os.path.join(out, "lines.json"), "w"), indent=1)
print(total, lines)
