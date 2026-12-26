"""Footbridges over streets: the mapped decks with their stairs, for build_city.py (records, trees) and build_street.py (nothing else stands there)."""
import math
from shapely.geometry import LineString, Point
from shapely.strtree import STRtree

FOOT = ('footway', 'pedestrian', 'path', 'cycleway')
STREET = ('trunk', 'primary', 'secondary', 'tertiary', 'trunk_link', 'primary_link', 'secondary_link', 'residential', 'unclassified', 'motorway')
SKIP = [(-3040, 1190, -2890, 1340)]      # the station's own passages: js/landmarks.js
TOP, RUN = 5.7, 15.0


def footbridges(R, line, ground=lambda p: True):
    roads, decks, steps = [], [], []
    for e in R:
        t = e.get('tags') or {}; h = t.get('highway')
        if not e.get('geometry') or len(e['geometry']) < 2 or t.get('area') == 'yes' or t.get('tunnel') not in (None, 'no'): continue
        l = [tuple(p) for p in line(e['geometry'])]; br = t.get('bridge') not in (None, 'no')
        if h in STREET and not br: roads.append((LineString(l), t))
        elif h in FOOT and br: decks.append((l, t, e['id']))
        elif h == 'steps': steps.append(l)
    tr = STRtree([r[0] for r in roads]); out = []
    ends = [p for l, _, _ in decks for p in (l[0], l[-1])]
    for l, t, i in decks:
        L = LineString(l); mid = L.interpolate(.5, True)
        if any(a < mid.x < c and b < mid.y < d for a, b, c, d in SKIP) or L.length < 9: continue
        X = sorted((L.project(L.intersection(roads[k][0]).centroid), k) for k in tr.query(L) if roads[k][0].crosses(L)); X = [(s, k) for s, k in X if roads[k][1]['highway'] not in ('residential', 'unclassified') or L.length < 60]
        if not X: continue
        # piers: on the median between two one-way carriageways; both ends always
        P = []
        for (s0, a), (s1, b) in zip(X, X[1:]):
            if s1 - s0 > 6.5 and s1 - s0 < 40: P.append((s0 + s1) / 2)
        if len(P) > 1: P = [min(P, key=lambda s: abs(s - (X[0][0] + X[-1][0]) / 2))] if L.length < 75 else P[::2]
        S = []
        for q, inner in ((l[0], l[1]), (l[-1], l[-2])):
            if sum(math.dist(q, p) < .6 for p in ends) > 1: continue      # goes on as another deck
            f = []
            for s in steps:
                d = [math.dist(q, p) for p in s]; k = min(range(len(s)), key=d.__getitem__)
                if d[k] > 1.6: continue
                for part in (s[k:], s[k::-1]):
                    if len(part) > 1 and LineString(part).length > 3: f.append(part)
            f2 = []
            for part in f:
                n = LineString(part).length; g = max(10.5, min(n, 22)); a, b = part[-2], part[-1]; part = list(part)
                if n < g: k = (g - n) / math.dist(a, b); part[-1] = (b[0] + (b[0] - a[0]) * k, b[1] + (b[1] - a[1]) * k)
                elif n > g: c = LineString(part); part = [p for p in part if c.project(Point(p)) < g - .5] + [(lambda w: (w.x, w.y))(c.interpolate(g))]
                f2.append(part)
            if not f2:      # stairs not mapped: one flight each way along the street
                n = X[0] if q == l[0] else X[-1]; r = roads[n[1]][0]; s = r.project(Point(q)); a, b = r.interpolate(max(0, s - 6)), r.interpolate(s + 6); d = math.hypot(b.x - a.x, b.y - a.y) or 1; u = ((b.x - a.x) / d, (b.y - a.y) / d); f2 = [[q, (q[0] + u[0] * e * RUN, q[1] + u[1] * e * RUN)] for e in (1, -1)]
            S += f2
        out.append(dict(name=t.get('name', ''), l=l, piers=P, stairs=S, id=i, over=len(X)))
    return out


def footprint(b): return [LineString(b['l']).buffer(2.6, cap_style=3)] + [LineString(s).buffer(1.9, cap_style=3) for s in b['stairs']]
