"""Generates the game's original, tileable PBR texture set.

Every layer is synthesised from periodic (FFT-filtered) noise and shaped patterns, so all
textures tile seamlessly and carry no third-party licence.

Output per layer:  <size>/<nn>_c.webp  albedo
                   <size>/<nn>_n.webp  R,G = tangent normal xy, B = roughness
Run:  python3 tools/gen_textures.py
"""
import os, sys, numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageFilter, ImageDraw

N = 1024
OUT = os.path.join(os.path.dirname(__file__), '..', 'client', 'public', 'textures')
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / N

def spec(seed, beta=2.0, lo=1, hi=512, ax=1.0, ay=1.0):
    """Periodic noise with power-law spectrum, normalised to 0..1. ax/ay stretch it."""
    r = np.random.default_rng(seed)
    f = np.fft.rfft2(r.standard_normal((N, N)).astype(np.float32))
    ky = np.fft.fftfreq(N) * N * ay
    kx = np.fft.rfftfreq(N) * N * ax
    k = np.sqrt(ky[:, None] ** 2 + kx[None] ** 2)
    a = np.where((k >= lo) & (k <= hi), 1 / np.maximum(k, 1e-3) ** (beta / 2 + .5), 0)
    n = np.fft.irfft2(f * a, s=(N, N)).astype(np.float32)
    n = (n - n.mean()) / (n.std() + 1e-9)
    return np.clip(n * .2 + .5, 0, 1)

def blur(a, r):
    ky = np.fft.fftfreq(N)[:, None]; kx = np.fft.rfftfreq(N)[None]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (kx ** 2 + ky ** 2)), s=(N, N)).astype(np.float32)

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def worley(seed, n, jitter=.9):
    """Periodic cellular noise on an n x n grid: F1, F2, cell id."""
    r = np.random.default_rng(seed); px = r.random((n, n)) * jitter; py = r.random((n, n)) * jitter
    gx, gy = xx * n, yy * n; ix, iy = gx.astype(int), gy.astype(int)
    f1 = np.full((N, N), 9., np.float32); f2 = f1.copy(); cid = np.zeros((N, N), int)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            cx, cy = ix + dx, iy + dy; mx, my = cx % n, cy % n
            d = np.hypot(cx + px[my, mx] - gx, cy + py[my, mx] - gy)
            c = d < f1
            f2 = np.where(c, f1, np.minimum(f2, d)); cid = np.where(c, my * n + mx, cid); f1 = np.where(c, d, f1)
    return f1.astype(np.float32), f2.astype(np.float32), cid

def col(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255

def mix(a, b, t):
    return a + (b - a) * t[..., None]

def ramp(t, stops):
    out = np.zeros((N, N, 3), np.float32) + col(stops[0][1])
    for (p0, c0), (p1, c1) in zip(stops, stops[1:]):
        out = np.where((t >= p0)[..., None], mix(np.zeros((N, N, 3), np.float32) + col(c0), col(c1), np.clip((t - p0) / (p1 - p0), 0, 1)), out)
    return out

def save(i, c, h, rough, strength=1.0, cav=.5):
    """albedo c, height h (0..1), roughness. Bakes a cavity term from h into the albedo."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * N / 90 * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * N / 90 * strength
    inv = 1 / np.sqrt(dx * dx + dy * dy + 1)
    cavity = np.clip(1 + (h - blur(h, 10)) * cav * 2.2, .45, 1.25)
    c = np.clip(c * cavity[..., None], 0, 1)
    nr = np.stack([-dx * inv * .5 + .5, dy * inv * .5 + .5, np.broadcast_to(np.clip(rough, .04, 1), (N, N))], -1)
    for size, q in ((1024, 80), (512, 78)):
        d = os.path.join(OUT, str(size)); os.makedirs(d, exist_ok=True)
        for a, s, qq in ((c, 'c', q), (nr, 'n', q + 6)):
            im = Image.fromarray((a * 255 + .5).astype(np.uint8))
            if size != N: im = im.resize((size, size), Image.LANCZOS)
            im.save(f'{d}/{i:02d}_{s}.webp', quality=qq, method=4)

def bricks(rows, cols, gap, seed, offset=.5):
    """Running-bond mask: height profile, per-brick random, distance to edge."""
    v = yy * rows; r = v.astype(int); u = xx * cols + (r % 2) * offset; c = np.floor(u).astype(int) % cols
    fu, fv = u % 1, v % 1
    e = np.minimum(np.minimum(fu, 1 - fu) / cols, np.minimum(fv, 1 - fv) / rows)
    rnd = np.random.default_rng(seed).random((rows, cols, 3)).astype(np.float32)[r, c]
    return ss(gap * .5, gap * 1.6, e + (spec(seed + 9, 1.4, 8) - .5) * gap * .9), rnd, e

# ---- layers ---------------------------------------------------------------
def concrete():
    n, f = spec(1, 2.2), spec(2, .8, 40); w = blur((spec(3, .2, 100) > .79).astype(np.float32), 1.6)
    st = spec(4, 2.6, 1, 60, 3, .5)
    seam = np.minimum(np.abs(xx % 1 - .5), np.abs(yy % .5 - .25)); s = ss(.0, .0035, seam)
    crack = ss(0, .012, np.abs(spec(5, 2.4, 2) - .5)) * .9 + .1; crack = np.maximum(crack, ss(.46, .56, spec(6, 2, 1, 20)))
    h = .55 + (n - .5) * .14 + (f - .5) * .10 - w * .3; h = h * (.75 + .25 * s) * (.8 + .2 * crack)
    c = ramp(n * .6 + st * .4, [(0, '#76736c'), (.4, '#9a978f'), (.62, '#b0ada4'), (1, '#c9c5ba')]) * (.8 + .2 * crack[..., None])
    save(0, c, h, .82 + (n - .5) * .3, .7)
def plaster():
    n, f = spec(11, 2), spec(12, 1, 30); peel = ss(.735, .755, spec(13, 2.1, 2) + (f - .5) * .12); st = spec(14, 2.5, 1, 80, 4, .4)
    h = .6 + (f - .5) * .12 + (n - .5) * .08 - peel * .22
    c = ramp(st * .5 + n * .5, [(0, '#b7b2a8'), (.45, '#dedad0'), (1, '#f4f1e9')])
    c = mix(c, ramp(f, [(0, '#8c8276'), (1, '#b3a798')]), peel)
    save(1, c, h, .88 + (n - .5) * .1, .8)
def brick():
    m, r, e = bricks(16, 6, .0045, 21); n = spec(22, 1.4, 6); g = spec(23, 2.2)
    c = ramp(r[..., 0] * .7 + n * .3, [(0, '#5f3529'), (.35, '#87483a'), (.65, '#a45e47'), (1, '#bd8064')])
    c = mix(ramp(n, [(0, '#8d877c'), (1, '#b8b2a4')]), c, m); c = mix(c, col('#cfc8ba'), ss(.66, .8, g) * .4)
    save(2, c, m * (.62 + r[..., 1] * .16) + (n - .5) * .16 + .1, .9, .9, .7)
def corrugated():
    w = np.sin(xx * 2 * np.pi * 24) * .5 + .5; g, f = spec(31, 2.2, 1, 200, 2.5, .6), spec(32, 1, 30)
    lap = ss(0, .006, np.minimum(yy, 1 - yy)); rust = ss(.68, .82, g + (f - .5) * .3 + (1 - lap) * .2)
    c = ramp(f * .5 + g * .5, [(0, '#b2b2b0'), (.5, '#d6d6d3'), (1, '#efefec')]); c = mix(c, ramp(f, [(0, '#56301c'), (1, '#9b5c34')]), rust * .85)
    save(3, c, w * .75 * (.85 + .15 * lap) + f * .05, .45 + rust * .45 + (f - .5) * .12, .75, .35)
def panel():
    g, f = spec(41, 2.1), spec(42, 1, 40); gx, gy = xx * 2 % 1, yy * 2 % 1
    e = np.minimum(np.minimum(gx, 1 - gx), np.minimum(gy, 1 - gy)); seam = ss(.004, .014, e)
    bx, by = np.abs((gx * 6) % 1 - .5) / 6, np.minimum(np.abs(gy - .045), np.abs(gy - .955)); riv = 1 - ss(.006, .010, np.hypot(bx, by))
    chip = ss(.73, .76, g + (f - .5) * .35 + (1 - ss(.0, .05, e)) * .08)
    c = ramp(g, [(0, '#c4c4c2'), (.5, '#dededb'), (1, '#efefec')]); c = mix(c, ramp(f, [(0, '#4c3123'), (1, '#83583c')]), chip); c *= (.55 + .45 * seam)[..., None]
    save(4, c, .5 * seam + riv * .22 - chip * .06 + f * .03, .42 + chip * .4 + (g - .5) * .3, .7, .4)
def planks(i, rows, seed, stops, gap=.004, rough=.78):
    v = yy * rows; r = v.astype(int); rnd = np.random.default_rng(seed).random((rows, 4)).astype(np.float32)
    u = (xx + rnd[r, 0]) % 1; e = np.minimum(np.minimum(v % 1, 1 - v % 1) / rows, np.minimum(u, 1 - u))
    grain = spec(seed + 1, 1.5, 2, 512, 14, 1); grain = np.take_along_axis(grain, ((xx * N + rnd[r, 0] * N) % N).astype(int), 1)
    m = ss(gap * .4, gap * 1.5, e); wear = spec(seed + 2, 2)
    c = ramp(grain * .75 + rnd[r, 1] * .25, stops) * (.86 + .24 * rnd[r, 2])[..., None] * (.35 + .65 * m)[..., None]
    nail = 1 - ss(.0025, .0045, np.hypot(np.minimum(u, 1 - u) - .02, (np.abs(v % 1 - .5) - .27) / rows)); c = mix(c, col('#33302d'), nail * .8)
    save(i, c, m * .55 + (grain - .5) * .35 + (rnd[r, 3]) * .1, rough + (wear - .5) * .25, .75, .5)
def woodplanks(): planks(5, 8, 51, [(0, '#4e3a2a'), (.4, '#7a5e43'), (.65, '#957454'), (1, '#b6976f')])
def rooftile():
    R, C = 10, 10; v = yy * R; r = v.astype(int); u = xx * C + (r % 2) * .5; fu, fv = u % 1, v % 1; c0 = np.floor(u).astype(int) % C
    rnd = np.random.default_rng(61).random((R, C)).astype(np.float32)[r, c0]; f, g = spec(62, 1.2, 12), spec(63, 2.2)
    arch = np.sqrt(np.clip(1 - (fu * 2 - 1) ** 2, 0, 1)); h = arch * .5 + fv * .4
    edge = ss(0, .07, fv) * ss(0, .1, np.minimum(fu, 1 - fu))
    c = ramp(rnd * .6 + f * .4, [(0, '#b98f7d'), (.5, '#dfb8a4'), (1, '#f7dccb')]) * (.45 + .55 * edge)[..., None]; c = mix(c, col('#6f7358'), ss(.64, .8, g) * .45)
    save(6, c, h * (.6 + .4 * edge) + f * .06, .78, .7, .6)
def asphalt():
    f1, f2, cid = worley(71, 110); rnd = np.random.default_rng(72).random(110 * 110).astype(np.float32)[cid]; g, n = spec(73, 2.3), spec(74, 1, 40)
    crack = 1 - ss(0, .009, np.abs(spec(75, 2.6, 2) - .5)); crack *= ss(.5, .6, spec(76, 2, 1, 12)); patch = ss(.61, .625, spec(77, 2.8, 1, 24))
    h = (1 - ss(.1, .6, f1)) * .45 + n * .12; c = ramp(rnd * .4 + n * .3 + g * .3, [(0, '#35363a'), (.5, '#54555a'), (1, '#77787b')])
    c = mix(c, c * .9, patch); c = mix(c, col('#1d1c1c'), crack * .85); save(7, c, h * (1 - patch * .3) - crack * .4 + .3, .9 - patch * .15, .55, .4)
def dirt():
    n, f, g = spec(81, 1.9), spec(82, 1.1, 20), spec(83, 2.4); f1, _, cid = worley(84, 46); s = np.random.default_rng(85).random(46 * 46).astype(np.float32)[cid]
    st = (1 - ss(.13, .22, f1)) * (s > .72); c = ramp(n * .6 + f * .4, [(0, '#5f4a35'), (.4, '#86694b'), (.65, '#a18461'), (1, '#c2a67e')])
    c = mix(c, ramp(s, [(0, '#8b8478'), (1, '#b5ada0')]), st * .85); save(8, c, n * .45 + f * .25 + st * .28, .95, .7)
def blades(seed, count, lmin, lmax, stops, bg, width=3):
    """Paints thousands of wrapped strokes: used for grass and leaf litter."""
    r = np.random.default_rng(seed); S = N; im = Image.new('RGB', (S, S), tuple((col(bg) * 255).astype(int))); hm = Image.new('L', (S, S), 40)
    d, dh = ImageDraw.Draw(im), ImageDraw.Draw(hm); cs = [col(c) for _, c in stops]
    for k in range(count):
        z = k / count; x, y = r.random(2) * S; a = r.normal(-np.pi / 2, .9); L = r.uniform(lmin, lmax); t = np.clip(z * .65 + r.random() * .35, 0, .999) * (len(cs) - 1)
        c = cs[int(t)] * (1 - t % 1) + cs[int(t) + 1] * (t % 1); c = tuple((c * 255).astype(int)); b = r.normal(0, .5)
        p = [(x, y), (x + np.cos(a) * L * .5, y + np.sin(a) * L * .5), (x + np.cos(a + b) * L, y + np.sin(a + b) * L)]
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                q = [(px + ox, py + oy) for px, py in p]
                if all(px < -5 or px > S + 5 or py < -5 or py > S + 5 for px, py in q): continue
                d.line(q, fill=c, width=width, joint='curve'); dh.line(q, fill=int(50 + z * 200), width=width)
    return np.asarray(im, np.float32) / 255, np.asarray(hm, np.float32) / 255
def grass():
    c, h = blades(91, 26000, 14, 46, [(0, '#39491f'), (.4, '#58702f'), (.75, '#7c9542'), (1, '#a3b45c')], '#3a3a22'); n, g = spec(92, 2.4), spec(93, 2.2)
    c = c * (.82 + .4 * n)[..., None]; c = mix(c, c * col('#ffe4a0') * 1.15, ss(.5, .75, g) * .45); save(9, c, blur(h, .8), .93, .55, .45)
def sand():
    n, f, w = spec(101, 2.2), spec(102, .4, 80), spec(103, 2.6, 1, 40); rip = np.sin((yy * 22 + (w - .5) * 7 + (n - .5) * 1.5) * 2 * np.pi) * .5 + .5
    c = ramp(n * .5 + f * .2 + rip * .3, [(0, '#c2a273'), (.45, '#dcc08f'), (.7, '#ead3a6'), (1, '#f7e7c4')]); save(10, c, rip * .3 + n * .25 + f * .12, .93, .5, .3)
def rock():
    a = sum((1 - np.abs(spec(111 + i, 2.2, 1.5 * 2 ** i, 40 * 2 ** i) * 2 - 1)) * .55 ** i for i in range(4)); a = (a - a.min()) / np.ptp(a)
    f1, f2, _ = worley(115, 7); cr = ss(0, .1, f2 - f1 + (spec(116, 1.8, 3) - .5) * .25); f = spec(117, 1, 30); str_ = spec(118, 2, 1, 300, .5, 5)
    h = a * .5 + cr * .25 + f * .1 + str_ * .15; c = ramp(h * .5 + str_ * .5, [(0, '#4c4740'), (.4, '#7b746a'), (.65, '#9b9387'), (1, '#c4bcad')]) * (.6 + .4 * cr)[..., None]
    c = mix(c, col('#76804f'), ss(.63, .8, spec(119, 2.3)) * .4); save(11, c, h, .88, 1.15, .6)
def gravel():
    f1, f2, cid = worley(121, 40); s = np.random.default_rng(122).random((1600, 2)).astype(np.float32)[cid]; f = spec(123, 1, 20); m = ss(.02, .22, f2 - f1)
    c = ramp(s[..., 0] * .7 + f * .3, [(0, '#6d665b'), (.4, '#8f877a'), (.7, '#ada598'), (1, '#cdc6b9')]) * (.35 + .65 * m)[..., None]; save(12, c, m * (.4 + s[..., 1] * .4) + f * .08, .9, .7, .6)
def floortile():
    gx, gy = xx * 6, yy * 6; e = np.minimum(np.minimum(gx % 1, 1 - gx % 1), np.minimum(gy % 1, 1 - gy % 1)); m = ss(.012, .035, e); ck = ((gx.astype(int) + gy.astype(int)) % 2).astype(np.float32)
    s = np.random.default_rng(131).random((6, 6)).astype(np.float32)[gy.astype(int), gx.astype(int)]; g, f = spec(132, 2.1), spec(133, 1.4, 10)
    c = mix(ramp(g * .6 + s * .4, [(0, '#a7a294'), (1, '#dcd7c9')]), ramp(g * .6 + s * .4, [(0, '#66695f'), (1, '#949889')]), ck) * (.5 + .5 * m)[..., None]; c = mix(c, col('#5c5140'), ss(.6, .85, g) * .55)
    save(13, c, m * .5 + s * .05 + f * .06, .45 + ss(.4, .75, g) * .4, .5, .4)
def stoneblock():
    m, r, e = bricks(6, 4, .009, 141); n, f, g = spec(142, 1.8, 3), spec(143, 1, 24), spec(144, 2.3)
    c = ramp(r[..., 0] * .5 + n * .5, [(0, '#746b5d'), (.4, '#978c7a'), (.7, '#b3a893'), (1, '#d3c8b1')]); c = mix(ramp(f, [(0, '#5a5346'), (1, '#7e7462')]), c, m); c = mix(c, col('#66703f'), ss(.62, .78, g) * .5)
    save(14, c, m * (.45 + r[..., 1] * .15) + n * .25 + f * .1, .92, 1.0, .65)
def container():
    w = (xx * 9) % 1; prof = ss(.06, .2, w) * (1 - ss(.56, .7, w)); f, g = spec(152, 1, 30), spec(151, 2.2, 1, 150, 3, .5)
    rust = ss(.7, .79, g + (f - .5) * .4 + (yy > .92) * .08); c = ramp(g * .5 + f * .3 + prof * .2, [(0, '#b9b9b6'), (.5, '#dcdcd8'), (1, '#f3f3ef')]); c = mix(c, ramp(f, [(0, '#4a2a1a'), (1, '#8f5331')]), rust * .9)
    save(15, c, prof * .8 + f * .04, .5 + rust * .4, .8, .3)
def rust():
    n, f, g = spec(161, 2), spec(162, 1.1, 12), spec(163, 2.4); c = ramp(n * .6 + f * .4, [(0, '#38231a'), (.35, '#6a3d24'), (.6, '#94592f'), (.85, '#a9754a'), (1, '#b7a08c')])
    save(16, c, n * .3 + f * .3, .85, .7)
def fabric():
    k = 128; warp = np.sin(xx * k * 2 * np.pi) * .5 + .5; weft = np.sin(yy * k * 2 * np.pi) * .5 + .5; ck = ((xx * k * 2).astype(int) + (yy * k * 2).astype(int)) % 2
    h = np.where(ck, warp, weft); n, w = spec(171, 2.3), spec(172, 2.6, 1, 30); c = ramp(n * .6 + h * .4, [(0, '#b0aea8'), (.5, '#d5d3cc'), (1, '#efede6')])
    save(17, c, h * .12 + w * .8, .95, .8, .3)
def parquet(): planks(18, 12, 181, [(0, '#6a4326'), (.45, '#8d5f39'), (.7, '#a87749'), (1, '#c39560')], .0022, .5)
def paving():
    f1, f2, cid = worley(191, 9, .75); s = np.random.default_rng(192).random((81, 2)).astype(np.float32)[cid]; f, n, g = spec(193, 1, 24), spec(194, 1.9), spec(195, 2.3); m = ss(.03, .11, f2 - f1 + (f - .5) * .05)
    c = mix(ramp(f, [(0, '#6d5f49'), (1, '#94835f')]), ramp(s[..., 0] * .5 + n * .5, [(0, '#8d8471'), (.5, '#b3a88f'), (1, '#d6cab0')]), m); c = mix(c, col('#6f7a42'), (1 - m) * ss(.45, .6, g) * .8)
    save(19, c, m * (.45 + s[..., 1] * .12) + n * .15 + f * .08, .88, .75, .5)
def bark():
    a = 1 - np.abs(spec(201, 1.8, 2, 512, .7, 3.2) * 2 - 1); f = spec(202, 1.1, 20); h = ss(.35, 1, a) * .7 + f * .15; c = ramp(1 - h * .8 + (f - .5) * .3, [(0, '#8d765c'), (.35, '#75604a'), (.7, '#54432f'), (1, '#33281c')]); save(20, c, 1 - h, .95, .9, .5)
def window():
    g, f = spec(211, 2.2), spec(212, 1.2, 10); c = ramp(g, [(0, '#23323a'), (.6, '#3c5059'), (1, '#6c7f83')]); save(21, c, f * .03, .12 + ss(.45, .8, g) * .4, .4, 0)
def litter():
    c, h = blades(221, 9000, 10, 30, [(0, '#3b2f1c'), (.35, '#5d4929'), (.7, '#7a6236'), (1, '#8f7c46')], '#2f2718', 6); g = spec(222, 2.2); c = mix(c, c * col('#9fc46a') * 1.3, ss(.5, .7, g) * .6); save(22, c, blur(h, 1.2), .95, .6, .5)
def cliff():
    a = spec(231, 2.1, 1, 300, .6, 3.5); b = 1 - np.abs(spec(232, 2, 2, 200, 2.5, .8) * 2 - 1); f = spec(233, 1, 24); h = a * .5 + b * .35 + f * .12
    c = ramp(a * .6 + b * .3 + f * .1, [(0, '#4b4238'), (.4, '#7a6d5b'), (.62, '#9c8d75'), (1, '#c9b998')]); c = mix(c, col('#6d7a3c'), ss(.58, .75, spec(234, 2.4)) * .5); save(23, c, h, .9, 1.2, .6)

def camo():
    a, b, c, w = spec(301, 2.4, 2, 60, 1, 1.5), spec(302, 2.3, 2, 70, 1, 1.5), spec(303, 2.2, 3, 80, 1, 1.6), spec(304, 2.7, 1, 26)
    m = np.stack([ss(.53, .54, a), ss(.56, .57, b), ss(.6, .61, c)], -1); Image.fromarray((m * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(f'{OUT}/camo.webp', quality=82)
    dx = (np.roll(w, -1, 1) - np.roll(w, 1, 1)) * 9; dy = (np.roll(w, -1, 0) - np.roll(w, 1, 0)) * 9; f = spec(305, 1, 60); k = 1 / np.sqrt(dx * dx + dy * dy + 1)
    Image.fromarray((np.stack([-dx * k * .5 + .5, dy * k * .5 + .5, f], -1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(f'{OUT}/cloth.webp', quality=88)

LAYERS = [concrete, plaster, brick, corrugated, panel, woodplanks, rooftile, asphalt, dirt, grass, sand, rock, gravel, floortile, stoneblock, container, rust, fabric, parquet, paving, bark, window, litter, cliff]
def run(i): (camo if i == 99 else LAYERS[i])()
if __name__ == '__main__':
    ids = [int(a) for a in sys.argv[1:]] or [*range(len(LAYERS)), 99]
    with ProcessPoolExecutor(4) as ex: list(ex.map(run, ids))
