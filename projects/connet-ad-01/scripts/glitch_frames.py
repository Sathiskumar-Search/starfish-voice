"""Six baked glitch frames for the hook (guide section 4), deterministic.
g0-g2: blown-out white frames with horizontal smear, stretch bands, mosaic blocks and colour blocks.
g3-g5: presenter in horizontal slices shifted sideways with RGB split (60/30/10 px, split 12/6/3 px).
usage: python glitch_frames.py <presenter.mp4> <out_dir>"""
import os, sys
import cv2, numpy as np

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
cap = cv2.VideoCapture(src)
ok, base = cap.read()
H, W = base.shape[:2]
rng = np.random.default_rng(7)


def slices(img, amp, split, seed):
    r = np.random.default_rng(seed)
    o = img.copy()
    y = 0
    while y < H:
        h = int(r.integers(12, 70))
        dx = int(r.integers(-amp, amp + 1))
        o[y:y + h] = np.roll(img[y:y + h], dx, axis=1)
        y += h
    b, g, rr = cv2.split(o)
    rr = np.roll(rr, split, axis=1); b = np.roll(b, -split, axis=1)
    return cv2.merge([b, g, rr])


def blown(img, k, seed):
    r = np.random.default_rng(seed)
    o = cv2.convertScaleAbs(img, alpha=1.0 + 0.5 * k, beta=90 + 40 * k)
    o = cv2.blur(o, (int(60 + 40 * k), 1))  # horizontal smear
    for _ in range(6):  # pixel-stretch bands
        y = int(r.integers(0, H - 40)); h = int(r.integers(8, 40))
        o[y:y + h] = o[y:y + 1].repeat(h, 0) if r.random() < 0.5 else o[y:y + h, :1].repeat(W, 1)
    for _ in range(5):  # mosaic blocks
        x, y = int(r.integers(0, W - 160)), int(r.integers(0, H - 160))
        blk = o[y:y + 160, x:x + 160]
        o[y:y + 160, x:x + 160] = cv2.resize(cv2.resize(blk, (8, 8)), (160, 160), interpolation=cv2.INTER_NEAREST)
    for c in [(255, 255, 0), (0, 230, 255)]:  # cyan / yellow corruption blocks (BGR)
        x, y = int(r.integers(0, W - 200)), int(r.integers(0, H - 60))
        o[y:y + int(r.integers(14, 50)), x:x + int(r.integers(80, 220))] = c
    o[int(H * 0.08):int(H * 0.2), int(W * 0.3):int(W * 0.7)] = (150, 150, 150)  # grey slab over the head
    return o


frames = [blown(base, 1.0, 1), blown(base, 0.7, 2), blown(base, 0.4, 3),
          slices(base, 60, 12, 4), slices(base, 30, 6, 5), slices(base, 10, 3, 6)]
for i, f in enumerate(frames):
    cv2.imwrite(os.path.join(out, f"g{i}.jpg"), f, [cv2.IMWRITE_JPEG_QUALITY, 92])
print("wrote", len(frames), "glitch frames", W, H)
