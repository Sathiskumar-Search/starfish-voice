# Kannadasan philosophy video v2 (editing only)

Same voice-over and same lip sync clips as v1. What changed:

- Presenter shown wide (full seated figure) on the studio white, slow pull back, no punch-in zooms.
- One fixed logo on a dark navy glass bar at the top for the whole video.
- Premium type: Noto Serif Tamil for poems and titles in gold and ivory, clean captions without pills.
- 10 AI scenes (Fish, seedream-4-5, 500 credits each, 5,000 total) with slow camera moves:
  s01 book and lamp, s02 life circle (cartoon), s03 stained veshti, s04 boy with muddy shirt (cartoon),
  s05 washerman at the stone, s06 gem polishing (cartoon), s07 river and temple, s08 white cloths drying,
  s09 banyan tree shade (cartoon), s10 family receiving clean clothes (cartoon).
- Light leaks, gold light sweeps at chapter changes, vignette, grain.

Build: replace `__CAPS__` in index.tpl.html with caps_inline.json (see ../composition), render with HyperFrames 0.10.25,
mix audio with mix_v2.py, then encode at 720x1280 with loudnorm -14 LUFS.
