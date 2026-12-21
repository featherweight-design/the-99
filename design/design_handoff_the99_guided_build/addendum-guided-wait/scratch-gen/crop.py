import sys, numpy as np
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert("RGB")).astype(np.int16)
H, W, _ = im.shape
if W < 1500:  # phone: collapse the longest run of uniform rows inside the sheet
    band = im[:, 40:W-40]
    uni = (band.max(axis=1) - band.min(axis=1)).max(axis=1) < 6
    best = (0, 0); i = 0
    while i < H:
        if uni[i]:
            j = i
            while j < H and uni[j]: j += 1
            if j - i > best[1] - best[0]: best = (i, j)
            i = j
        else: i += 1
    a, b = best
    if b - a > 120:
        im = np.concatenate([im[:a + 48], im[b - 48:]])
else:  # desktop: the dialog's box + 40px
    c = im[5, 5]
    diff = np.abs(im - c).max(axis=2) > 10
    ys, xs = np.where(diff)
    y0, y1, x0, x1 = max(0, ys.min() - 80), min(H, ys.max() + 80), max(0, xs.min() - 80), min(W, xs.max() + 80)
    im = im[y0:y1, x0:x1]
out = Image.fromarray(im.astype(np.uint8))
out.save(dst, "WEBP", quality=88)
print(dst, out.size)
