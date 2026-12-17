"""Warp the composition cues onto a voice-over and build the final mix at -14 LUFS.
usage: python warp_mix.py <cues.json> <voice_dir with voice.wav+lines.json> <out_dir>"""
import json, subprocess, sys, os
cues, vd, out = sys.argv[1:4]
L = json.load(open(os.path.join(vd, "lines.json")))
WA = [0, 0.34, 0.35, 5.49, 5.69, 9.31, 9.51, 14.77, 14.97, 19.75, 19.95, 24.17, 24.37, 28.29, 28.49, 30.21, 30.45]
WB = [0, 0.34]
for l in L["lines"]: WB += [l["start"], l["end"]]
WB.append(L["total"])
def W(t):
    for i in range(1, len(WA)):
        if t <= WA[i]: return WB[i-1] + (t - WA[i-1]) * (WB[i] - WB[i-1]) / (WA[i] - WA[i-1])
    return t + WB[-1] - WA[-1]
c = json.load(open(cues))
for x in c: x["t"] = round(W(x["t"]), 3)
os.makedirs(out, exist_ok=True)
json.dump(c, open(os.path.join(out, "cues.json"), "w"))
here = os.path.dirname(os.path.abspath(__file__))
subprocess.run([sys.executable, os.path.join(here, "sfx.py"), os.path.join(out, "cues.json"), os.path.join(vd, "voice.wav"), out], check=True)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", os.path.join(out, "mix.wav"), "-af", "loudnorm=I=-14:TP=-1.7", "-ar", "48000", os.path.join(out, "mix14.wav")], check=True)
print("WB", WB)
