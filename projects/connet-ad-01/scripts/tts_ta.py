"""Tamil voice-over with AI4Bharat Indic-TTS (FastPitch + HiFi-GAN), one wav per line.
usage: python tts_ta.py <model_dir with fastpitch/ hifigan/> <lines.json> <out_dir> [speaker]"""
import json, os, sys
import numpy as np, soundfile as sf
from TTS.utils.synthesizer import Synthesizer

M, lines, out = sys.argv[1], json.load(open(sys.argv[2])), sys.argv[3]
spk = sys.argv[4] if len(sys.argv) > 4 else None
fp = os.path.join(M, "fastpitch")
cfg = json.load(open(os.path.join(fp, "config.json")))
cfg["speakers_file"] = os.path.join(fp, "speakers.pth")
cfg["model_args"]["speakers_file"] = cfg["speakers_file"]
fixed = os.path.join(fp, "config_fixed.json")
json.dump(cfg, open(fixed, "w"))
s = Synthesizer(tts_checkpoint=os.path.join(fp, "best_model.pth"), tts_config_path=fixed,
                tts_speakers_file=cfg["speakers_file"],
                vocoder_checkpoint=os.path.join(M, "hifigan", "best_model.pth"),
                vocoder_config=os.path.join(M, "hifigan", "config.json"))
names = list(s.tts_model.speaker_manager.name_to_id) if s.tts_model.speaker_manager else []
print("speakers", names)
spk = spk or ("male" if "male" in names else names[0])
os.makedirs(out, exist_ok=True)
for i, l in enumerate(lines, 1):
    w = np.array(s.tts(l["say"], speaker_name=spk), dtype=np.float32)
    sf.write(os.path.join(out, f"line{i}.wav"), w, s.output_sample_rate)
    print(i, round(len(w) / s.output_sample_rate, 2), "s", flush=True)
