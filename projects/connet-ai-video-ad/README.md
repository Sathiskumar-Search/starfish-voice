# CONNET AI Video Creation ad (Tamil, 45 s)

- `index.html`: HyperFrames 0.10.25 composition (1080x1920, 44.7 s, GSAP timeline).
- `tools/retime.py`, `tools/retime2.py`: cut pauses and speed the Fish voice-over by 14%; retime.py also retimes the lip-synced presenter clips to match.
- `tools/mix.py`: voice plus sound effects (no music).
- `audio/`: raw Fish TTS (voice "Vinay", s3-pro).
- `render/`: delivered video.

Presenter: earlier CONNET avatar clip. v1 used Fish pixverse lip sync (retimed 14%). v2 uses Fish veed lip sync made directly on the final fast voice (1.68 s + 5.7 s + 8.88 s), shifted 3 frames earlier.
Brand (v2): logo, colours (#FB4746, #2C2E31, #08394B) and Chivo font taken from connet.in; logo files in `brand/`.
Showcase clips are cut from the sample AI videos supplied by the client.

## v3 (premium edit)
- Presenter shown full frame (no edge fade), with clean wide / close zoom cuts.
- All on-screen text in English (Chivo); voice stays Tamil.
- Real shoot footage (Pexels, free licence) for the "no camera / no studio / no shooting" beats: `stock/` (video ids 34536744, 37903841, 34550102).
- Background music: "Tech Corporate" by NastelBom (Pixabay, royalty free), ducked under the voice: `audio/`.
- Sample clips shown as framed cards so labels never cover the clips' own captions.
- New dark end card with the white logo (`brand/logo_white.png`).
