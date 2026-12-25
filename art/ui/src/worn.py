# A sheet of worn paint, used as a mask over the big lettering. Alpha only.
#   python3 art/ui/src/worn.py   writes art/ui/worn.webp
import os, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom, map_coordinates
rng = np.random.default_rng(11); W, H = 1600, 700
def noise(s, seed):
    r = np.random.default_rng(seed); n = gaussian_filter(r.standard_normal((H, W)), s, mode='wrap'); return (n - n.mean()) / n.std()
big, mid, fine = noise(70, 1), noise(9, 2), noise(1.6, 3)
chips = mid + .55 * fine + .5 * big                       # flakes, thicker in some places
a = 1 - np.clip((chips - 2.35) / .16, 0, 1)
r = np.random.default_rng(4); s = np.zeros((H, W))        # scratches, mostly down and to the right
for _ in range(46):
    x, y, l, t = r.uniform(0, W), r.uniform(0, H), r.uniform(40, 340), r.normal(.5, .25)
    k = np.arange(int(l * 2)) / 2; xs = (x + np.cos(t) * k).astype(int) % W; ys = np.clip(y + np.sin(t) * k + np.sin(k / 40) * 2, 0, H - 1).astype(int)
    s[ys, xs] = np.maximum(s[ys, xs], np.sin(np.pi * k / l) * r.uniform(.4, 1))
a *= 1 - np.clip(gaussian_filter(s, .7) * 2.2, 0, .9)
a *= .93 + .07 * np.clip(noise(30, 6), -1, 1)             # uneven coat
im = np.zeros((H, W, 4), np.uint8); im[..., :3] = 255; im[..., 3] = (np.clip(a, 0, 1) * 255).astype(np.uint8)
f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'worn.webp'); Image.fromarray(im).save(f, quality=60, alpha_quality=70, method=6); print(os.path.getsize(f))
