# Starfish After Sales video

- Final: `render/starfish_after_sales_720p.mp4` (49.6 s, 720x1280, -14 LUFS)
- Script: `script_v2.md` (approved). Voice: cloned Starfish Presenter Voice, Energetic Ad style (`build/vo.mp3`).
- Composition (HyperFrames + GSAP): `composition/index.html`, audio mix `composition/mix.py`, music bed `composition/music.py` (procedural, royalty free).

## Credits used (Fish Audio)
| Item | Credits |
|---|---|
| Voiceover, s3-pro, 47.5 s | 972 |
| Presenter lip sync, aurora-v2 720P, 19 s | 36,860 |
| **Total** | **37,832** |

Motion graphics, editing, music and sound effects: no credits.

## Stock footage (Pexels, free licence)
35578331 and 7480057 (engineer tiles, 3 modes background), 8426047 (dealer handshake), 4872888 (video call),
7019230 (spare parts), 41644604 (documentation binder), 6324565 (training video laptop).

## Language versions (languages/)
Tamil, Hindi, Malayalam, Kannada, Telugu: cloned voice on Fish (s3-pro, energetic), 11,562 credits total
(ta 2,522, hi 1,994, ml 2,465, kn 2,312, te 2,269). Lines aligned to the English scene cues (`align.py`),
free local lip sync (Wav2Lip GAN, `lipsync2.py`) + GFPGAN v1.4 mouth restore (`restore.py`), captions translated
(`caps.json`, Noto Sans fonts), titles kept in English. Renders: `render/starfish_after_sales_<language>_720p.mp4`.
