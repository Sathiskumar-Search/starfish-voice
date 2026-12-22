# CONNET AI Video Creation ad (Tamil, 45 s)

- `index.html`: HyperFrames 0.10.25 composition (1080x1920, 44.7 s, GSAP timeline).
- `tools/retime.py`, `tools/retime2.py`: cut pauses and speed the Fish voice-over by 14%; retime.py also retimes the lip-synced presenter clips to match.
- `tools/mix.py`: voice plus sound effects (no music).
- `audio/`: raw Fish TTS (voice "Vinay", s3-pro).
- `render/`: delivered video.

Presenter: earlier CONNET avatar clip. v1 used Fish pixverse lip sync (retimed 14%). v2 uses Fish veed lip sync made directly on the final fast voice (1.68 s + 5.7 s + 8.88 s), shifted 3 frames earlier.
Brand (v2): logo, colours (#FB4746, #2C2E31, #08394B) and Chivo font taken from connet.in; logo files in `brand/`.
Showcase clips are cut from the sample AI videos supplied by the client.
