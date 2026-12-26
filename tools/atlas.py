"""Buildings traced from satellite photographs, for the places OpenStreetMap leaves blank.

raw/atlas/{city,binhai}.json comes from tools/fetch_atlas.py. One record per outline:
[height m, 1 if its own shadow was measured, roof r, g, b, ring dm, hole dm ...], world decimetres.
The outlines are drawn from 3 m pictures and have ragged edges, so they are squared here, turned to
line up with their neighbours, kept off roads and water, and given a type from size, height, roof and land use.
"""
import json, math, os, collections
import numpy as np, shapely
from shapely import affinity
from shapely.geometry import Polygon, Point, box
from shapely.strtree import STRtree


def polys(g):
    if g is None or g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [p for q in g.geoms for p in polys(q)] if hasattr(g, 'geoms') else []

def h01(*a):
    v = 2166136261
    for x in a:
        for ch in str(x).encode(): v = ((v ^ ch) * 16777619) & 0xffffffff
    v ^= v >> 15; v = (v * 2246822519) & 0xffffffff; v ^= v >> 13
    return v / 4294967296

def rect(cx, cz, w, d, a):
    c, s = math.cos(a), math.sin(a)
    return Polygon([(cx + x * c - z * s, cz + x * s + z * c) for x, z in ((-w/2, -d/2), (w/2, -d/2), (w/2, d/2), (-w/2, d/2))])

def axis(p):
    """main direction of the walls as a unit vector at four times the angle, times total length"""
    r = np.asarray(p.simplify(1.5).exterior.coords); e = np.diff(r, axis=0); L = np.hypot(e[:, 0], e[:, 1]); t = np.arctan2(e[:, 1], e[:, 0]) * 4
    w = L ** 1.5; return complex((w * np.cos(t)).sum(), (w * np.sin(t)).sum()) / max(1e-6, w.sum())

def square(p, a, thr=4.0):
    """rectangle (cx, cz, w, d, a) if the outline is close to one, else a polygon with right angles only"""
    c = p.centroid; q = affinity.rotate(p, -a, origin=c, use_radians=True); x0, z0, x1, z1 = q.bounds; w, d = x1 - x0, z1 - z0; A = p.area; fill = A / max(1e-6, w * d)
    if fill > .76 or A < 130:
        if w >= d: W = w * fill ** .25; D = A / W
        else: D = d * fill ** .25; W = A / D
        X, Z = (x0 + x1) / 4 + q.centroid.x / 2, (z0 + z1) / 4 + q.centroid.y / 2; dx, dz = X - c.x, Z - c.y; cs, sn = math.cos(a), math.sin(a)
        return (c.x + dx * cs - dz * sn, c.y + dx * sn + dz * cs, W, D, a)
    r = np.asarray(q.simplify(1.8).exterior.coords)[:-1]; E = []        # [horizontal?, coordinate, weight, start along the wall]
    for (ax, az), (bx, bz) in zip(r, np.roll(r, -1, 0)):
        h = abs(bx - ax) >= abs(bz - az); L = math.hypot(bx - ax, bz - az)
        if E and E[-1][0] == h and abs(E[-1][1] - ((az + bz) / 2 if h else (ax + bx) / 2)) < thr: e = E[-1]; e[1] = (e[1] * e[2] + ((az + bz) / 2 if h else (ax + bx) / 2) * L) / (e[2] + L); e[2] += L
        elif E and E[-1][0] == h: E.append([not h, ax if h else az, .1]); E.append([h, (az + bz) / 2 if h else (ax + bx) / 2, L])
        else: E.append([h, (az + bz) / 2 if h else (ax + bx) / 2, L])
    while len(E) > 4 and E[0][0] == E[-1][0]:
        a_, b_ = E[0], E.pop(); a_[1] = (a_[1] * a_[2] + b_[1] * b_[2]) / (a_[2] + b_[2]); a_[2] += b_[2]
    def length(i): return abs(E[(i + 1) % len(E)][1] - E[i - 1][1])
    while len(E) > 4:                                                    # drop the shortest steps, joining the walls on both sides
        i = min(range(len(E)), key=length)
        if length(i) >= thr: break
        n = len(E); a_, b_ = E[i - 1], E[(i + 1) % n]; a_[1] = (a_[1] * a_[2] + b_[1] * b_[2]) / (a_[2] + b_[2]); a_[2] += b_[2]; E = [e for k, e in enumerate(E) if k not in (i, (i + 1) % n)]
    if len(E) >= 4 and len(E) % 2 == 0 and all(E[k][0] != E[k - 1][0] for k in range(len(E))):
        v = [(E[k][1], E[k - 1][1]) if E[k - 1][0] else (E[k - 1][1], E[k][1]) for k in range(len(E))]; g = Polygon(v)
        if g.is_valid and .78 < g.area / A < 1.25 and g.intersection(q).area > .72 * A:
            if len(v) == 4: X0, Z0, X1, Z1 = g.bounds; dx, dz = (X0 + X1) / 2 - c.x, (Z0 + Z1) / 2 - c.y; cs, sn = math.cos(a), math.sin(a); return (c.x + dx * cs - dz * sn, c.y + dx * sn + dz * cs, X1 - X0, Z1 - Z0, a)
            return affinity.rotate(g, a, origin=c, use_radians=True)
    g = p.simplify(2.2); return g if g.is_valid and g.geom_type == 'Polygon' else p.simplify(.5)

shp = lambda s: rect(*s) if isinstance(s, tuple) else s
# the heights in the record flatten out above 40 m; towers measured in photographs from the big wheel (2020) give the true ones
LIFT = ([0, 40, 45, 51, 63, 75, 94, 118], [0, 40, 52, 67, 82, 98, 118, 135])
FLOORS = [2, 3, 4, 5, 6, 7, 11, 13, 15, 17, 18, 21, 24, 26, 28, 30, 32, 33, 36, 40]


class Grid:
    """a 10 m map made from the photographs of 2026, 0..1: 'built' = how sure we are that something stands there, 'green' = vegetation index"""
    def __init__(s, raw, name='built'):
        import cv2
        s.a = cv2.imread(os.path.join(raw, 'atlas', name + '.png'), 0); s.m = json.load(open(os.path.join(raw, 'atlas', 'built.json')))
    def at(s, x, z):
        i, j = int((x - s.m['x0']) / s.m['m']), int((z - s.m['z0']) / s.m['m'])
        return s.a[j, i] / 255 if 0 <= i < s.m['w'] and 0 <= j < s.m['h'] else 0


class Photo(Grid):
    """the Sentinel-2 picture itself, 10 m a pixel; colours come back as 4 bits a channel"""
    def __init__(s, raw):
        import cv2
        s.a = cv2.imread(os.path.join(raw, 'atlas', 'photo.jpg'))[..., ::-1]; s.m = json.load(open(os.path.join(raw, 'atlas', 'built.json')))
    def raw(s, x, z):
        i, j = int((x - s.m['x0']) / s.m['m']), int((z - s.m['z0']) / s.m['m'])
        return s.a[min(max(j, 0), s.m['h'] - 1), min(max(i, 0), s.m['w'] - 1)]
    def roof(s, g):
        b = g.buffer(-4) if g.area > 900 else g; b = g if b.is_empty else b; x0, z0, x1, z1 = b.bounds; n = 5 if g.area < 4000 else 9
        X, Z = (v.ravel() for v in np.meshgrid(np.linspace(x0, x1, n + 2)[1:-1], np.linspace(z0, z1, n + 2)[1:-1])); k = shapely.contains_xy(b, X, Z)
        P = [s.raw(x, z) for x, z in zip(X[k], Z[k])] or [s.raw(g.centroid.x, g.centroid.y)]; return pack(np.median(P, 0))

pack = lambda c: (min(15, int(c[0]) >> 4) << 8) | (min(15, int(c[1]) >> 4) << 4) | min(15, int(c[2]) >> 4)


def crowns(raw, name):
    """tree crowns from the canopy height map: x, z, height, evergreen 0..1"""
    f = os.path.join(raw, 'atlas', 'trees_' + name)
    if not os.path.exists(f + '.bin'): return None
    m = json.load(open(f + '.json')); a = np.fromfile(f + '.bin', np.dtype([('x', '<u2'), ('z', '<u2'), ('h', 'u1'), ('e', 'u1')]))
    return a['x'] * m['step'] + m['x0'], a['z'] * m['step'] + m['z0'], a['h'] / 4, a['e'] / 255


def place(fn, ext, bpolys, asphalt, railbed, water, keepout, zone_at, village_at, photo=None):
    """-> records for the page and their shapes: boxes [style, cx, cz, w, d, ang, h, rgb] and outlines (style, h, polygon, rgb)"""
    if not os.path.exists(fn): return [], [], []
    R = json.load(open(fn)); P, M = [], []
    if os.environ.get('TRY'): x0_, z0_, x1_, z1_ = (v * 10 for v in ext.buffer(60).bounds); R = [r for r in R if x0_ < r[5][0] < x1_ and z0_ < r[5][1] < z1_]
    n0 = len(R)
    for r in R:
        g = Polygon(np.array(r[5]).reshape(-1, 2) / 10, [np.array(q).reshape(-1, 2) / 10 for q in r[6:]]); g = g if g.is_valid else g.buffer(0)
        for k in polys(g):
            if k.area > 16 and ext.contains(k.centroid): P.append(k); M.append(r[:5])
    log = collections.Counter(read=n0)
    # what the map already has wins; roads, tracks and water cut
    bt = STRtree(bpolys); solid = [q for g in (asphalt.buffer(1.2), railbed.buffer(2.5), water.buffer(2)) for q in tiled(g, ext)]; st = STRtree(solid); kt = STRtree(keepout) if keepout else None; Q, N = [], []
    for g, m in zip(P, M):
        if kt is not None and any(keepout[i].intersection(g).area > .08 * g.area for i in kt.query(g)): log['kept clear'] += 1; continue
        hit = [bpolys[i] for i in bt.query(g) if bpolys[i].intersects(g)]; ov = sum(b.intersection(g).area for b in hit)
        if ov > .22 * g.area or ov > 0 and ov > .6 * sum(b.area for b in hit) and ov > .1 * g.area: log['already mapped'] += 1; continue
        cut = [b.buffer(3) for b in hit] + [solid[i] for i in st.query(g) if solid[i].intersects(g)]; a0 = g.area
        if cut:
            g = g.difference(shapely.union_all(cut)); left = [k for k in polys(g.buffer(-1.2).buffer(1.2)) if k.area > max(30, .12 * a0)]
            if sum(k.area for k in left) < .4 * a0: log['on a road or water'] += 1; continue
        else: left = [g]
        for k in left: Q.append(k); N.append(m)
    # directions: rows of housing share one
    X = np.array([axis(g) for g in Q]); C = np.array([[g.centroid.x, g.centroid.y] for g in Q]); A = np.array([g.area for g in Q]); t = STRtree([Point(*c) for c in C]); S = []
    for i, g in enumerate(Q):
        j = t.query(Point(*C[i]).buffer(130)); w = np.sqrt(A[j]) * np.abs(X[j]) ** 2; nb = (w * X[j]).sum() / max(1e-6, w.sum()); own = X[i]; d = abs(math.remainder(np.angle(own) - np.angle(nb), 2 * math.pi)) / 4
        a = np.angle(nb if (d < math.radians(7) and abs(nb) > .55) or (abs(own) < .35 and abs(nb) > .5) else own) / 4; S.append(square(g, a))
    # squared shapes must not run into each other
    order = np.argsort(-A); G = [shp(s) for s in S]; gt = STRtree(G); alive = np.ones(len(S), bool); done = np.zeros(len(S), bool)
    for i in order:
        g = G[i]
        for j in gt.query(g):
            if not done[j] or not alive[j] or j == i: continue
            ov = G[j].intersection(g).area
            if ov > .3 * g.area: alive[i] = False; log['overlapping'] += 1; break
            if ov > 1.5:
                k = max(polys(g.difference(G[j].buffer(.8))), key=lambda q: q.area, default=None)
                if k is None or k.area < 24: alive[i] = False; break
                a = S[i][4] if isinstance(S[i], tuple) else np.angle(X[i]) / 4; S[i] = square(k, a); g = G[i] = shp(S[i])
        done[i] = True
    boxes, outs, shapes = [], [], []
    for i in np.where(alive)[0]:
        g = G[i]; ov = sum(solid[k].intersection(g).area for k in st.query(g) if solid[k].intersects(g))
        if ov > .06 * g.area:
            k = max(polys(g.difference(shapely.union_all([solid[k] for k in st.query(g)]))), key=lambda q: q.area, default=None)
            if k is None or k.area < .5 * g.area: log['on a road or water'] += 1; continue
            S[i] = k.simplify(.8); g = shp(S[i])
        h, own, r_, g_, b_ = N[i]; h = float(np.interp(h, *LIFT)); rgb = pack((r_, g_, b_)); c = g.centroid; z = zone_at(c); ar = g.area; r = h01(round(c.x), round(c.y)); isr = isinstance(S[i], tuple)
        if isr: x, y, w, d, a = S[i]; sh, ln = min(w, d), max(w, d)
        else: q = np.asarray(g.minimum_rotated_rectangle.exterior.coords); l = sorted((math.dist(q[0], q[1]), math.dist(q[1], q[2]))); sh, ln = l
        blue, white, red = b_ - r_ > 14, min(r_, g_, b_) > 168, r_ - b_ > 26 and r_ > 105
        if h < 7.6 and village_at(c, z, red) and sh < 60 and ar < 6000: style = 'village'
        elif z == 'industrial' or ((blue or white) and ar > 800 and h < 17 and z not in ('residential', 'school', 'hospital')): style = ('shed' if ar > 420 and h < 19 else 'plain' if h < 13 else 'office'); h = min(max(h, 6.5 if ar > 420 else 3.4), 13.5) if style == 'shed' else h
        elif h < 7.6: style = 'plain' if ar < 420 else 'retail' if z in ('retail', 'commercial') else 'shed' if ar > 1500 else 'plain'; h = max(3.3, h)
        elif z in ('school', 'hospital'): style = 'school' if h < 40 else 'office'
        elif h >= 27: style = 'tower' if (sh < 24 and ar < 1900 and z not in ('commercial', 'retail')) or (sh < 31 and ln > 3.4 * sh) or (z == 'residential' and ar < 5200) else ('glass' if r > .8 and ar < 2600 else 'office') if ar < 5200 else 'retail'
        elif sh < 20.5 and ln > 17 and ar < 2600 and z not in ('retail',): style = 'walkup'
        elif ar > 1500: style = 'retail'
        elif ar < 420 and z not in ('commercial', 'retail'): style = 'walkup' if h > 12 and z == 'residential' and sh > 9 else 'plain'; h = h if style == 'walkup' else min(h, 14)      # small square blocks: stair houses, workshops, guard houses
        elif ar < 130: style = 'plain'; h = min(h, 11)
        else: style = 'office'
        if style == 'retail': h = min(h, 24 + 8 * r)
        if style in ('walkup', 'tower'):
            f = (h - 1.1) / 2.95; F = min((k for k in FLOORS if style == 'tower' or 3 <= k <= 7), key=lambda k: abs(k - f) / (1 if k < 8 else 1.6)); h = F * 2.95 + 1.1
            if style == 'tower' and F < 11: h = 11 * 2.95 + 1.1
        elif style in ('office', 'glass', 'school'): h = max(1, round((h - .9) / 3.6)) * 3.6 + .9
        log[style] += 1; shapes.append(g)
        if not isr and style == 'village' and ar > 260:             # a whole hamlet in one ragged outline: rows of courtyard houses inside it
            a = np.angle(X[i]) / 4; q = affinity.rotate(g, -a, origin=c, use_radians=True); x0, z0, x1, z1 = q.bounds; nz, nx = max(1, round((z1 - z0) / 13.5)), max(1, round((x1 - x0) / 13.2)); dz, dx = (z1 - z0) / nz, (x1 - x0) / nx; cs, sn = math.cos(a), math.sin(a)
            for k in range(nz):
                for i_ in range(nx):
                    u, v = x0 + (i_ + .5) * dx, z0 + k * dz + 3.4; e = h01(round(u), round(v))
                    if q.intersection(box(u - dx / 2, v - 3.4, u + dx / 2, v + 3.4)).area < 4.2 * dx: continue
                    X0, Z0 = c.x + (u - c.x) * cs - (v - c.y) * sn, c.y + (u - c.x) * sn + (v - c.y) * cs; boxes.append(['village', X0, Z0, dx - .5, 6.6, a, 3.1 + .7 * e if h < 5.4 or e < .7 else 6.2, pack(photo.raw(X0, Z0)) if photo else rgb])
            continue
        if not isr: outs.append((style, h, g, rgb)); continue
        while a > math.pi / 4: a -= math.pi / 2; w, d = d, w
        while a <= -math.pi / 4: a += math.pi / 2; w, d = d, w
        if style == 'village' and not (w < 9 and d > 14):           # strips of courtyard houses run together in the picture: take them apart again
            nz, nx = max(1, round(d / 13.5)), max(1, round(w / 13.5)); cs, sn = math.cos(a), math.sin(a)
            for k in range(nz):
                for i_ in range(nx):
                    u, dd = -w / 2 + (i_ + .5) * w / nx, min(6.8, d / nz); v = -d / 2 + k * d / nz + dd / 2; e = h01(round(x + u), round(y + v)); boxes.append(['village', x + u * cs - v * sn, y + u * sn + v * cs, w / nx - .5, dd, a, 3.1 + .7 * e if h < 5.4 or e < .7 else 6.2, pack(photo.raw(x + u * cs - v * sn, y + u * sn + v * cs)) if photo else rgb])
            continue
        if d > w: w, d, a = d, w, a + math.pi / 2 if a <= 0 else a - math.pi / 2
        if style == 'walkup' and d > 13.2: d = max(12, min(14, d * .82))
        boxes.append([style, x, y, w, d, a, h, rgb])
    print('satellite buildings', dict(log), 'boxes', len(boxes), 'outlines', len(outs)); return boxes, outs, shapes


def tiled(g, ext, n=250):
    if g.is_empty: return []
    x0, z0, x1, z1 = ext.bounds; o = []
    for x in np.arange(x0, x1, n):
        c = shapely.clip_by_rect(g, x, z0, x + n, z1)
        if c.is_empty: continue
        for z in np.arange(z0, z1, n): o += polys(shapely.clip_by_rect(c, x, z, x + n, z + n).buffer(0))
    return o
