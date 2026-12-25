"""Paints the original foliage atlas (leaf cluster, pine branch, palm frond, fern) and the grass tuft strip."""
import os, numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(__file__), '..', 'client', 'public', 'textures'); S = 1024
rng = np.random.default_rng(5)
def leaf(d, x, y, a, L, W, c, vein=True):
    n = 9; ca, sa = np.cos(a), np.sin(a); up, dn = [], []
    for i in range(n + 1):
        t = i / n; w = W * np.sin(np.pi * t ** .8) * (1 - .25 * t); px, py = x + ca * L * t, y + sa * L * t; up.append((px - sa * w, py + ca * w)); dn.append((px + sa * w, py - ca * w))
    mid = [(x + ca * L * i / n, y + sa * L * i / n) for i in range(n + 1)]
    d.polygon(up + mid[::-1], fill=tuple(int(v * .86) for v in c) + (255,)); d.polygon(dn + mid[::-1], fill=tuple(int(min(255, v * 1.08)) for v in c) + (255,))
    if vein: d.line(mid, fill=tuple(int(min(255, v * 1.3)) for v in c) + (255,), width=max(1, int(W / 7)))
def lerpc(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
def finish(im, size):
    im = im.resize((size, size if im.width == im.height else size // (im.width // im.height)), Image.LANCZOS); a = np.asarray(im).astype(np.float32)
    # bleed colour under transparent texels so mip-maps do not get dark fringes
    rgb, al = a[..., :3], a[..., 3:] / 255; acc, w = rgb * al, al.copy()
    for r in (2, 6, 16, 48):
        k = Image.fromarray(np.clip(acc, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)); kw = np.asarray(Image.fromarray((np.clip(w[..., 0], 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32)[..., None] / 255
        fill = np.asarray(k, np.float32) / np.maximum(kw, 1e-3); miss = (w < .02) & (kw > .01); acc = np.where(miss, np.clip(fill, 0, 255), acc); w = np.where(miss, 1, w)
    m = rgb[al[..., 0] > .9].mean(0); rgb2 = np.where(w > .02, acc / np.maximum(w, 1e-3), m)
    return np.concatenate([np.clip(np.where(al > .6, rgb, rgb2), 0, 255), a[..., 3:]], -1).astype(np.uint8)
def cluster():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im); tips = []
    for k in range(9):
        a = -np.pi / 2 + (k - 4) * .27 + rng.normal(0, .06); L = rng.uniform(260, 430); x, y = S / 2, S * .93; pts = [(x, y)]
        for i in range(8): a += rng.normal(0, .07); x += np.cos(a) * L / 8 * 1.6; y += np.sin(a) * L / 8 * 1.6; pts.append((x, y)); tips.append((x, y, a))
        d.line(pts, fill=(86, 66, 44, 255), width=8)
    items = [(tx + rng.normal(0, 34), ty + rng.normal(0, 34), ta + rng.normal(0, 1.1)) for tx, ty, ta in tips for _ in range(9)]; rng.shuffle(items)
    for i, (x, y, a) in enumerate(items):
        t = i / len(items); c = lerpc((54, 82, 34), (142, 172, 74), min(1, max(0, t * .8 + rng.normal(0, .14)))); leaf(d, x, y, a, rng.uniform(62, 96), rng.uniform(17, 25), c)
    return im
def pine():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    def twig(x, y, a, L, w, depth):
        n = int(L / 9); 
        for i in range(n):
            t = i / n; px, py = x + np.cos(a) * L * t, y + np.sin(a) * L * t + 40 * t * t
            for s in (-1, 1):
                nl = rng.uniform(62, 92) * (1 - .45 * t); aa = a + s * rng.uniform(.5, .95); c = lerpc((30, 58, 38), (92, 130, 70), rng.random() * .7 + .3 * t); d.line([(px, py), (px + np.cos(aa) * nl, py + np.sin(aa) * nl)], fill=c + (255,), width=5)
            if depth and i % 9 == 5 and t < .85: twig(px, py, a + (1 if (i // 9) % 2 else -1) * .72, L * .55 * (1 - t * .5), w * .6, 0)
        d.line([(x, y), (x + np.cos(a) * L, y + np.sin(a) * L + 40)], fill=(84, 62, 42, 255), width=int(w))
    twig(S * .5, S * .97, -np.pi / 2, S * .88, 13, 1); return im
def palm():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im); n = 62
    for s in (-1, 1):
        for i in range(n):
            t = i / n; y = S * .985 - t * S * .93; L = (np.sin(np.pi * (t * .86 + .1)) ** .7) * S * .43 + 10; a = -np.pi / 2 + s * (1.28 - .75 * t); c = lerpc((60, 96, 40), (158, 184, 82), rng.random() * .6 + .4 * t); leaf(d, S / 2, y, a + rng.normal(0, .035), L, 13 - 5 * t, c)
    d.line([(S / 2, S), (S / 2, S * .06)], fill=(150, 150, 82, 255), width=13); return im
def fern():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for k in rng.permutation(11):
        a = -np.pi / 2 + (k - 5) * .27 + rng.normal(0, .05); L = S * rng.uniform(.62, .86); bend = (k - 5) * .07; x, y = S / 2 + (k - 5) * 9, S * .985; base = lerpc((50, 84, 36), (136, 170, 72), rng.random())
        for i in range(34):
            t = i / 34; a += bend / 9; x += np.cos(a) * L / 34; y += np.sin(a) * L / 34; w = 86 * np.sin(np.pi * min(1, t * .9 + .12)) * (1 - .3 * t)
            for s in (-1, 1): leaf(d, x, y, a + s * 1.12, w, 8, lerpc(base, (170, 192, 92), rng.random() * .3), False)
    return im
def grass():
    W, H = 2048, 512; im = Image.new('RGBA', (W, H)); d = ImageDraw.Draw(im)
    for i in range(300):
        t = i / 300; x = rng.uniform(40, W - 40); h = H * rng.uniform(.42, .97) * (1 - .15 * t); b = rng.normal(0, 75); w = rng.uniform(9, 17); c = lerpc((66, 92, 36), (176, 190, 92), min(1, max(0, t * .75 + rng.normal(.08, .14)))); L, R = [], []
        for k in range(9): q = k / 8; px, py = x + b * q * q, H - h * q; ww = w * (1 - q) ** .7; L.append((px - ww, py)); R.append((px + ww, py))
        d.polygon(L + R[::-1], fill=c + (255,))
    return im
if __name__ == '__main__':
    at = np.zeros((1024, 1024, 4), np.uint8)
    for i, f in enumerate((cluster, pine, palm, fern)): at[(i // 2) * 512:(i // 2) * 512 + 512, (i % 2) * 512:(i % 2) * 512 + 512] = finish(f(), 512)
    Image.fromarray(at).save(f'{OUT}/foliage.webp', quality=84, exact=True, method=4)
    Image.fromarray(finish(grass(), 1024)).save(f'{OUT}/grass.webp', quality=84, exact=True, method=4)
