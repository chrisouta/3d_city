#!/usr/bin/env python3
"""Rows of parked cars in yards and forecourts, placed by rule where the ground is really free.

usage: build_parking.py DATA_DIR [OUT_FILE]      (run after build_street.py)
Works on a one metre map: paved yard ground, minus the lawn beds that js/ground.js draws, buildings, trees, fences,
street furniture and cars that are already there. Cars of city-street.json that stand on a lawn bed are taken out. Writes DATA_DIR/city-parking.json: [x, z, angle, count, fill] per row,
x and z in decimetres for the first car, angle in milliradians along the row, fill in percent.
"""
import json, math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS = None
D = sys.argv[1]; load = lambda f: json.load(open(os.path.join(D, f + '.json')))
R = 6200; N = 2 * R; X0 = Z0 = -R            # half size of the square, metres
KEEP = [(-1312, 226, -1257, 360), (-2322, -824, -2224, -734), (-2362, -905, -2288, -822), (2440, 440, 3110, 900), (2300, -1110, 2800, -370), (-1500, 300, -1330, 460), (-1830, -780, -1690, -660), (2590, -110, 2920, 175), (-3110, 1040, -2780, 1470), (-5760, -2590, -5290, -2200),
        (-1790, -130, -1670, -30), (-1960, -790, -1860, -700), (2600, 185, 2925, 470), (-1530, 145, -1380, 300), (-920, 5065, -640, 5345), (-2642, -838, -2392, -726), (3112, -412, 3152, -384)]


def raster(polys):
    im = Image.new('1', (N, N)); d = ImageDraw.Draw(im)
    for p in polys:
        q = [((x - X0), (z - Z0)) for x, z in p]
        if len(q) > 2 and max(a for a, _ in q) > 0 and min(a for a, _ in q) < N and max(b for _, b in q) > 0 and min(b for _, b in q) < N: d.polygon(q, fill=1)
    return np.array(im, bool)


def grow(a, n):
    for _ in range(n):
        b = a.copy(); b[1:] |= a[:-1]; b[:-1] |= a[1:]; b[:, 1:] |= a[:, :-1]; b[:, :-1] |= a[:, 1:]; a = b
    return a


# ---- the lawn beds of the ground shader, same functions as in js/ground.js
fr = lambda v: v - np.floor(v)
def h1(x, y): x, y = fr(x * .1031), fr(y * .1030); d = x * (y + 33.33) + y * (x + 33.33); x, y = x + d, y + d; return fr((x + y) * y * 17.)
def hb(i, j):      # the exact whole-number hash of the shader
    with np.errstate(over='ignore'):
        a, b = (np.asarray(i) + 32768).astype(np.int64).astype(np.uint32), (np.asarray(j) + 32768).astype(np.int64).astype(np.uint32); n = a * np.uint32(1597334677) ^ b * np.uint32(3812015801)
        n = (n ^ (n >> np.uint32(15))) * np.uint32(1597334677); n = n ^ (n >> np.uint32(13)); return (n & np.uint32(65535)) / 65536.
def ns(x, y):
    i, j = np.floor(x), np.floor(y); f, g = x - i, y - j; f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g)
    return (h1(i, j) * (1 - f) + h1(i + 1, j) * f) * (1 - g) + (h1(i, j + 1) * (1 - f) + h1(i + 1, j + 1) * f) * g
def fb(x, y): return ns(x, y) * .55 + ns(x * 2.13 + 7, y * 2.13 + 7) * .3 + ns(x * 4.7 + 3, y * 4.7 + 3) * .15
sm = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
_l = (np.asarray(Image.open(os.path.join(D, 'city-land.jpg')).convert('RGB'), np.float32) / 255) ** 2.2; _h, _w = _l.shape[0] // 2, _l.shape[1] // 2; L = _l[:_h * 2, :_w * 2].reshape(_h, 2, _w, 2, 3).mean((1, 3));      # second mip level, as the shader reads it
LB = (-9400, -9200, 12100, 7500)
def green(x, z):
    u, v = (x - LB[0]) / (LB[2] - LB[0]), (z - LB[1]) / (LB[3] - LB[1]); u, v = u * _w - .5, v * _h - .5; i, j = np.clip(np.floor(u).astype(int), 0, _w - 2), np.clip(np.floor(v).astype(int), 0, _h - 2); a, b = np.clip(u - i, 0, 1)[..., None], np.clip(v - j, 0, 1)[..., None]
    c = (L[j, i] * (1 - a) + L[j, i + 1] * a) * (1 - b) + (L[j + 1, i] * (1 - a) + L[j + 1, i + 1] * a) * b
    return sm(.88, 1.12, c[..., 1] / np.maximum(c[..., 0], .01))
def bed(x, z):
    k = 52 * sm(.44, .6, fb(x * .0023 + 3, z * .0023 + 3)); ox = x + (fb(x * .016, z * .016) - .5) * k; oz = z + (fb(x * .016 + 9, z * .016 + 9) - .5) * k
    cy = oz / 34; cx = ox / 46 + .43 * np.floor(cy); ix, iy = np.floor(cx), np.floor(cy); qx, qy = (cx - ix - .5) * 46, (cy - iy - .5) * 34; Hx, Hy = np.full_like(x, 23.), np.full_like(x, 17.)
    ga = green((ix + .5 - .43 * iy) * 46, (iy + .5) * 34); g, h = hb(ix + 17, iy + 17), hb(ix + 3, iy + 3)
    a = g < .62 - .42 * ga; Hx = np.where(a, Hx * .5, Hx); h = np.where(a, fr(h + .37 * (qx >= 0)), h); qx = np.where(a, np.abs(qx) - Hx, qx)
    a = g > .34 + .40 * ga; Hy = np.where(a, Hy * .5, Hy); h = np.where(a, fr(h + .59 * (qy >= 0)), h); qy = np.where(a, np.abs(qy) - Hy, qy)
    t = 1.2 + 1.3 * (hb(ix + 31, iy + 31) >= .6); Hx, Hy = Hx - t, Hy - t; ex, ey = np.abs(qx) - Hx + 1.6, np.abs(qy) - Hy + 1.6
    s = np.hypot(np.maximum(ex, 0), np.maximum(ey, 0)) + np.minimum(np.maximum(ex, ey), 0) - 1.6; s = np.where(h > .74, np.maximum(s, np.minimum(Hx, Hy) * .62 - np.hypot(qx, qy)), s)
    s = np.where(hb(ix + np.floor(h * 97), iy + 51) <= .12 + .88 * ga, s, 9.); return s + 1.6 * (.5 - green(x, z)) * (s <= 3)


# ---- ground kinds, painted in the same order as on screen
kind = Image.new('L', (N, N)); dr = ImageDraw.Draw(kind)
for tx, tz, layers in load('city-ground'):
    ox, oz = tx * 1000 - X0, tz * 1000 - Z0
    if ox > N or oz > N or ox + 1000 < 0 or oz + 1000 < 0: continue
    for k, v, t in layers:
        for i in range(0, len(t), 3): dr.polygon([(ox + v[2 * j] / 10, oz + v[2 * j + 1] / 10) for j in t[i:i + 3]], fill=k + 1)
kind = np.array(kind); yard = kind == 13; free = yard | (kind == 12) | (kind == 2); print('paved km2', round(free.sum() / 1e6, 1))
for j in range(0, N, 1000):
    z, x = np.nonzero(yard[j:j + 1000]); on = bed(x + X0 + .5, z + j + Z0 + .5) < 2.2; free[z[on] + j, x[on]] = False          # only where there is a yard
# cars that build_street.py stood along the walls without knowing about the lawns: take those on a bed out again
_f = os.path.join(D, 'city-street.json'); _t = open(_f, encoding='utf8').read().split('\n'); _i = [(i, json.loads(l.rstrip(','))) for i, l in enumerate(_t) if l.startswith('["pcar",')]
_p = np.array([(r[1] / 10, r[2] / 10) for _, r in _i]); _in = (np.abs(_p) < R - 1).all(1); _q = np.where(_in[:, None], _p, 0); _y = _in & yard[(_q[:, 1] - Z0).astype(int), (_q[:, 0] - X0).astype(int)] & (bed(_q[:, 0], _q[:, 1]) < .5)
_out = {i for (i, _), b in zip(_i, _y) if b}; _t = [l for i, l in enumerate(_t) if i not in _out]; _k = max(i for i, l in enumerate(_t) if l.startswith('[')); _t[_k] = _t[_k].rstrip(','); json.loads('\n'.join(_t)); open(_f, 'w', encoding='utf8').write('\n'.join(_t)); print('cars on lawns taken out', len(_out), 'of', len(_i))
print('without beds', flush=True) or print('left km2', round(free.sum() / 1e6, 1))
blds = []
for f in ('buildings', 'atlas', 'infill'):
    for b in load('city-' + f):
        if isinstance(b[4], list): r = b[4][0]; P = [(r[i] / 10, r[i + 1] / 10) for i in range(0, len(r), 2)]; st = b[0]
        else:
            st, x, z, w, d, a = b[:6]; c, s = math.cos(a), math.sin(a); W, H = w / 20, d / 20; P = [(x / 10 + u * W * c - v * H * s, z / 10 + u * W * s + v * H * c) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        blds.append((st, P))
dr = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'raw', 'drawn.json'); drawn = [[(r[i], r[i + 1]) for i in range(0, len(r), 2)] for r in json.load(open(dr))] if os.path.exists(dr) else []
solid = raster([p for _, p in blds] + drawn); block = grow(solid, 1)
def disc(x, z, r): x, z = x - X0, z - Z0; a, b, c, e = int(max(0, z - r)), int(z + r + 1), int(max(0, x - r)), int(x + r + 1); block[a:b, c:e] = True
for r in load('city-trees'):
    for i in range(2, len(r) - 2, 3):
        x, z = r[0] * 500 + r[i], r[1] * 500 + r[i + 1]
        if abs(x) < R - 5 and abs(z) < R - 5: block[int(z - Z0), int(x - X0)] = True
for r in load('city-street')[1:]:
    if not isinstance(r, list) or len(r) < 3: continue
    if r[0] == 'fence':
        for i in range(2, len(r) - 3, 2):
            a, b = (r[i] / 10, r[i + 1] / 10), (r[i + 2] / 10, r[i + 3] / 10); n = int(math.dist(a, b)) + 1
            for k in range(n + 1): x, z = a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n; abs(x) < R - 2 and abs(z) < R - 2 and block.__setitem__((int(z - Z0), int(x - X0)), True)
    else:
        x, z = (r[2] / 10, r[3] / 10) if r[0] == 'yard' else (r[1] / 10, r[2] / 10) if isinstance(r[1], (int, float)) and isinstance(r[2], (int, float)) else (1e9, 0); rad = 8 if r[0] == 'yard' else 3 if r[0] in ('pcar', 'gate') else 1.5
        if abs(x) < R - 9 and abs(z) < R - 9: disc(x, z, rad)
for a, b, c, e in KEEP: block[b - Z0:e - Z0, a - X0:c - X0] = True
ok = free & ~block; print('free km2', round(ok.sum() / 1e6, 1)); taken = np.zeros((N, N), bool); drive = free & ~solid

# ---- rows along the walls, then more rows across wide yards
CAR = np.array([(u, v) for u in (-.95, 0, .95) for v in (-2.3, -1.2, 0, 1.2, 2.3)]); rng = random.Random(7); rows = []; cars = 0
FILL = {0: 52, 1: 56, 2: 74, 3: 78, 4: 84, 5: 42, 6: 70, 9: 60}; DEEP = {2: 6, 3: 6, 4: 8, 5: 3, 6: 5}
OFF = [3.7, 14.6, 19.6, 30.4, 35.4, 46.2, 51.2, 62]
jobs = []
for st, P in blds:
    if st not in FILL: continue
    A = sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P))) / 2; cx = sum(p[0] for p in P) / len(P); cz = sum(p[1] for p in P) / len(P); far = math.hypot(cx, cz)
    if abs(A) < 90 or far > R - 120: continue
    for i in range(len(P)):
        a, b = P[i], P[(i + 1) % len(P)]; l = math.dist(a, b)
        if l < 11: continue
        e = ((b[0] - a[0]) / l, (b[1] - a[1]) / l); n = (e[1], -e[0]) if A > 0 else (-e[1], e[0])
        for k in range(DEEP.get(st, 2)): jobs.append((k, -l, st, a, e, n, l, far))
jobs.sort(key=lambda j: (j[0], j[1]))
def get(m, x, z): i, j = (z - Z0).astype(int), (x - X0).astype(int); return m[np.clip(i, 0, N - 1), np.clip(j, 0, N - 1)]
for k, _, st, a, e, n, l, far in jobs:
    if rng.random() > (1.02 if k else .92) - .5 * max(0, far - 3500) / 2700: continue
    m = int((l - 1.5) / 2.65); o = OFF[k]; u = (l - (m - 1) * 2.65) / 2 + np.arange(m) * 2.65; x, z = a[0] + e[0] * u + n[0] * o, a[1] + e[1] * u + n[1] * o
    sx = x[:, None] + CAR[:, 0] * e[0] + CAR[:, 1] * n[0]; sz = z[:, None] + CAR[:, 0] * e[1] + CAR[:, 1] * n[1]; good = (get(ok, sx, sz) & ~get(taken, sx, sz)).all(1)
    s = 1 if k in (0, 2, 4, 6) else -1; ax = x[:, None] + n[0] * s * np.array([4., 5.5, 7]); az = z[:, None] + n[1] * s * np.array([4., 5.5, 7]); good &= (get(drive, ax, az) & ~get(taken, ax, az)).sum(1) >= 2      # room to drive out
    i = 0
    while i < m:
        if not good[i]: i += 1; continue
        j = i
        while j < m and good[j] and j - i < 40: j += 1
        c = j - i
        if c >= (3 if k == 0 else 5):
            f = max(20, min(94, FILL[st] + rng.randint(-22, 14) - (8 * k if st < 4 else 4 * k))); rows.append([round(x[i] * 10), round(z[i] * 10), round(math.atan2(e[1], e[0]) * 1000), c, f]); cars += c * f / 100
            for q in range(i, j):
                w = np.linspace(-1.25, 1.25, 5)[:, None]; v = np.linspace(-2.5, 2.5, 9)[None]; X_, Z_ = x[q] + w * e[0] + v * n[0], z[q] + w * e[1] + v * n[1]; taken[(Z_ - Z0).astype(int).clip(0, N - 1), (X_ - X0).astype(int).clip(0, N - 1)] = True
        i = j + 1
rows.sort(key=lambda r: (r[0] // 3000, r[1] // 3000)); open(sys.argv[2] if len(sys.argv) > 2 else os.path.join(D, 'city-parking.json'), 'w').write('[' + ',\n'.join(json.dumps(r, separators=(',', ':')) for r in rows) + ']\n'); print('rows', len(rows), 'cars about', round(cars))
