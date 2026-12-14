# Starfish "Philosophy of Life" video

The brochure's English verse by Kaviarasu Kannadasan, explained by the Starfish presenter.
Final: `renders/starfish_philosophy_of_life_720p.mp4` (720x1280, about 84.5 s).

## Generation (Fish Audio, total 39,191 credits, under the 40,000 cap)
| Item | Model | Credits |
|---|---|---|
| Voiceover, 81.7 s, voice "Indian" (Chirag), speed 1.1 | s3-pro | 1,181 |
| Presenter lip sync, 18.08 s (three on-camera parts joined into one take) | creatify/aurora-v2/avatar 720P | 36,860 |
| B-roll: dhobi beating cloth on a washing stone, 5 s | minimax-sol-h3 720P | 1,150 |

## Presenter windows (voiceover time to talk.mp4 time)
- 0.00 to 7.95: welcome and intro (talk 0.00 to 7.95)
- 64.50 to 72.05: "That is how we see every cloth..." (talk 7.95 to 15.50)
- 79.10 to 81.68: "Starfish. Starting to finishing." (talk 15.50 to 18.08)

Everything else is code-made graphics (HyperFrames + GSAP) under the continuous voiceover.
Lines that repeat in the brochure appear twice on screen (a faded echo line) and are spoken once.

## Render
```
cd composition && npx --yes hyperframes@0.10.25 render -q delivery -o render_1080.mp4
ffmpeg -i render_1080.mp4 -vf scale=720:1280:flags=lanczos -c:v libx264 -crf 18 -c:a copy out_720p.mp4
```
