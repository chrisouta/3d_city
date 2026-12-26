"""Cross-sections of the avenues.

OpenStreetMap draws an avenue as two one-way lines, often with a service road on either side. In the photographs the two
halves nearly always share one sheet of asphalt with a low rail down the middle, and a white rail stands between the main
road and its service road. Here the distance to the other half is measured along every line; the satellite picture tells
whether anything green grows in between. Where nothing does, the asphalt is widened up to the rail.
"""
import math, collections
import numpy as np, shapely
from shapely.geometry import LineString, Point
from shapely.strtree import STRtree

RANK = {'motorway': 5, 'trunk': 4, 'primary': 3, 'secondary': 2, 'tertiary': 1, 'residential': 0, 'unclassified': 0}


def cross_sections(ways, green):
    """adds w['mid']: how far the asphalt reaches beyond the left edge (half the gap), w['midrail']: this line draws the rail, w['siderail']: list of (side, distance from the axis)"""
    use = [w for w in ways if w['h'] in RANK and not w['tun'] and len(w['l']) > 1 and LineString(w['l']).length > 8]
    S, own, D = [], [], []
    for k, w in enumerate(use):
        for a, b in zip(w['l'], w['l'][1:]):
            L = math.dist(a, b)
            if L > .5: S.append(LineString([a, b])); own.append(k); D.append(((b[0] - a[0]) / L, (b[1] - a[1]) / L))
    T = STRtree(S); out = []
    for k, w in enumerate(use):
        if w['h'] == 'residential' or w['h'] == 'unclassified': continue
        ls = LineString(w['l']); n = max(2, int(ls.length / 9)); opp, same = [], collections.defaultdict(list); m = 0
        for i in range(n):
            d = (i + .5) * ls.length / n; p = ls.interpolate(d); q = ls.interpolate(min(ls.length, d + .5)); r = ls.interpolate(max(0, d - .5)); L = math.hypot(q.x - r.x, q.y - r.y)
            if L < .2: continue
            m += 1; tx, tz = (q.x - r.x) / L, (q.y - r.y) / L; lx, lz = tz, -tx          # x east, z south: this points to the left of the direction of travel
            ray = LineString([(p.x + lx * 42, p.y + lz * 42), (p.x - lx * 24, p.y - lz * 24)]); best = None; near = {}
            for j in T.query(ray, predicate='intersects'):
                o = own[j]
                if o == k: continue
                c = D[j][0] * tx + D[j][1] * tz
                if abs(c) < .93: continue
                h = S[j].intersection(ray)
                if h.is_empty or h.geom_type != 'Point': continue
                s = (h.x - p.x) * lx + (h.y - p.y) * lz; u = use[o]
                if w['one'] and u['one'] and c < 0 and s > 3 and abs(RANK[u['h']] - RANK[w['h']]) <= 1 and (best is None or s < best[1]): best = (d, s, o, float(green.at(p.x + lx * s / 2, p.y + lz * s / 2)))
                elif abs(s) < 23 and abs(s) > 2 and not (w['one'] and u['one'] and c < 0): 
                    e = 1 if s > 0 else -1
                    if e not in near or abs(s) < abs(near[e][1]): near[e] = (d, s, o, float(green.at(p.x + lx * s / 2, p.y + lz * s / 2)))
            if best and not (1 in near and near[1][1] < best[1] * .6 and '辅路' in w['t'].get('name', '')): opp.append(best)
            for e, v in near.items(): same[e].append(v)
        w['_opp'] = opp; w['_n'] = m; w['_same'] = same; out.append(w)
    return use, out


def shifted(l, off):
    """the line moved sideways to the left of its direction, point by point"""
    o = []
    for i, p in enumerate(l):
        a, b = l[max(0, i - 1)], l[min(len(l) - 1, i + 1)]; L = math.dist(a[:2], b[:2]) or 1; d = off[i] if isinstance(off, (list, tuple, np.ndarray)) else off
        o.append((p[0] + (b[1] - a[1]) / L * d, p[1] - (b[0] - a[0]) / L * d))
    return o


def measure(ls, hits, n):
    """stations every 9 m with the measured distance, gaps filled in from both sides"""
    if not hits: return None
    st = np.array([h[0] for h in hits]); v = np.array([h[1] for h in hits]); d = (np.arange(n) + .5) * ls.length / n; y = np.interp(d, st, v)
    if n > 4: k = np.ones(5) / 5; y = np.convolve(np.pad(y, 2, mode='edge'), k, mode='valid')
    d = np.concatenate([[0], d, [ls.length]]); y = np.concatenate([[y[0]], y, [y[-1]]]); return d, y


def apply(ways, green, flat):
    """returns (asphalt strips, green strips, rails); changes w['w'], sets w['l2'] (true middle of the carriageway) and w['cs'] (1 rail on the left, 2 side road on the right, 4 main road on the left)"""
    use, out = cross_sections([w for w in ways if flat(w)], green); fill, park, rails = [], [], []; log = collections.Counter()
    side = lambda w: '辅路' in w['t'].get('name', '')
    key = lambda w, u: (side(w) - side(u)) * 10 + RANK[u['h']] - RANK[w['h']]          # > 0: w is the lesser road
    for w in use: w['cs'] = 0; w['w0'] = w['w']
    for w in out:
        if side(w) and w['one'] and not w['t'].get('lanes'): w['w'] = min(w['w'], 8.0)
    def strip(w, a, b): 
        ls = LineString(w['l']); d, x = a; _, y = b; P = [(lambda q: (q.x, q.y))(ls.interpolate(t)) for t in d]; A, B = shifted(P, list(x)), shifted(P, list(y)); g = shapely.make_valid(shapely.geometry.Polygon(A + B[::-1])); return g, A, B
    # side roads first: they give way to the main road
    for w in out:
        for e, L in w['_same'].items():
            L = [v for v in L if key(w, use[v[2]]) > 0]
            if len(L) < .5 * w['_n']: continue
            u = use[collections.Counter(v[2] for v in L).most_common(1)[0][0]]; ls = LineString(w['l']); d, D = measure(ls, [(v[0], abs(v[1])) for v in L], w['_n']); m = float(np.median(D)); hm = u['w'] / 2
            w['w'] = max(4.4, min(w['w'], 2 * (m - hm - .5))); gap = D - hm - w['w'] / 2; g = float(np.median([v[3] for v in L])); mg = float(np.median(gap)); w['cs'] |= 4 if e > 0 else 2; u['_right'] = u.get('_right', 0) + ls.length; w['_blocked'] = w.get('_blocked') or e > 0
            if mg > 9: continue
            a = (d, np.full(len(d), e * (w['w'] / 2 - .2))); b = (d, e * (np.maximum(w['w'] / 2, D - hm) + .2)); pg, _, _ = strip(w, a, b)
            if g >= .15 and mg > 1.6: park.append(pg); log['side green'] += 1
            else:
                fill.append(pg); log['side rail'] += 1; _, _, M = strip(w, a, (d, e * (w['w'] / 2 + np.maximum(gap, .3) / 2))); rails.append((5, w, M))
    for w in out:
        if w.get('_right', 0) > .5 * LineString(w['l']).length: w['cs'] |= 2
    # the two halves of an avenue
    for w in out:
        L = w['_opp']
        if not w['one'] or w.get('_blocked') or len(L) < .5 * w['_n']: continue
        ls = LineString(w['l']); d, D = measure(ls, [(v[0], v[1]) for v in L], w['_n']); u = use[collections.Counter(v[2] for v in L).most_common(1)[0][0]]; h = w['w'] / 2; g = float(np.mean([v[3] for v in L])); half = D / 2 - h; mg = 2 * float(np.median(half))
        if g >= (.36 if mg < 9 else .25 if mg < 14 else .16) and mg > 2.4 and mg < 30:      # crowns of street trees reach over narrow gaps
            park.append(strip(w, (d, np.full(len(d), h - .1)), (d, np.maximum(h, D / 2 + .15)))[0]); w['cs'] |= 8; log['green middle'] += 1; continue
        if mg > 17 or mg < -9: log['wide' if mg > 0 else 'overlap'] += 1; continue
        x = float(np.percentile(half, 30)) - .45; x = max(x, 5.6 - w['w']); fill.append(strip(w, (d, np.full(len(d), h + min(0, x) - .3)), (d, np.maximum(h + min(0, x), D / 2 + .1)))[0])
        M = strip(w, (d, D / 2), (d, D / 2))[1]; w['l2'] = shifted(w['l'], x / 2); w['w'] += x; w['cs'] |= 1; log['shared asphalt'] += 1
        a, b = w['l'][0], w['l'][-1]
        if (b[0] - a[0]) + .37 * (b[1] - a[1]) > 0: rails.append((6 if w['h'] in ('trunk', 'motorway') else 4, w, M))
    print('avenues', dict(log)); return fill, park, rails


if __name__ == '__main__':
    import json, sys, os
    sys.path.insert(0, 'tools'); import atlas, build_city as B
    E = json.load(open('raw/city/roads.json'))['elements']; ways = []
    for e in E:
        t = e.get('tags', {}); h = t.get('highway')
        if h not in B.ROAD_W or 'geometry' not in e: continue
        l = [((p['lon'] - 119.125) * 89245.6, -(p['lat'] - 36.7075) * 110977) for p in e['geometry']]; one = t.get('oneway') in ('yes', '1', 'true') or h == 'motorway'
        cl = B.ROAD_W[h]; wd = cl[0] if one else cl[1]; n = int(t['lanes']) if t.get('lanes', '').isdigit() else 0
        if n and h in B.MAJOR: wd = max(6.5, n * 3.5 + 1.5)
        ways.append(dict(id=e['id'], h=h, l=l, t=t, one=one, tun=bool(t.get('tunnel')), w=wd, n=n))
    import time; t0 = time.time(); use, out = cross_sections(ways, atlas.Grid('raw', 'green')); print(len(use), len(out), round(time.time() - t0, 1), 's')
    R = collections.defaultdict(list)
    for w in out:
        for _, s, o, g in w['_opp']: R[(w['t'].get('name', '?'), w['h'])].append((s, s - w['w'] / 2 - use[o]['w'] / 2, g, w['w']))
    A = sorted(R.items(), key=lambda k: -len(k[1])); G_ = []
    for k, v in A[:6]: a = np.array(v); print(k, 'samples', len(v), 'apart %.1f (%.1f..%.1f)' % (np.median(a[:, 0]), *np.percentile(a[:, 0], (15, 85))), 'gap %.1f' % np.median(a[:, 1]), 'green %.2f' % np.median(a[:, 2]), 'w', np.median(a[:, 3]))
    a = np.array([x for v in R.values() for x in v]); print('gaps', np.percentile(a[:, 1], (5, 20, 40, 50, 60, 80, 95)).round(1))
    for lo, hi in ((-9, 0), (0, 3), (3, 6), (6, 10), (10, 15), (15, 40)): q = a[(a[:, 1] >= lo) & (a[:, 1] < hi)]; print(lo, hi, len(q), 'green quantiles', np.percentile(q[:, 2], (10, 30, 50, 70, 90)).round(2) if len(q) else '')
    f, p, r = apply(ways, atlas.Grid('raw', 'green'), lambda w: True); print(round(sum(g.area for g in f)), 'm2 asphalt', round(sum(g.area for g in p)), 'm2 green', round(sum(LineString(m).length for *_, m in r)), 'm rails', collections.Counter(k for k, *_ in r))
    for nm in ('渤海路', '渤海路辅路', '福寿西街', '卧龙东街', '东风东街', '金马路'): v = [w for w in out if w['t'].get('name') == nm]; print(nm, collections.Counter(w['cs'] for w in v), 'width before %.1f after %.1f' % (np.mean([w['w0'] for w in v] or [0]), np.mean([w['w'] for w in v] or [0])))
