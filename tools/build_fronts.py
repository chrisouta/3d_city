"""Step after build_city.py: which walls have shops at street level.
    python3 tools/build_fronts.py raw data [city|binhai]
A wall gets shopfronts when it faces a public street at close range with no other building in between and does not belong to a
school, hospital or other closed compound; mapped shops and restaurants nearby settle doubtful cases. Adds a bit mask, one bit
per wall in drawing order, as the last field of every record of *-buildings.json, *-atlas.json and *-infill.json: field 7 for outlines, field 9 for boxes."""
import json, math, os, sys
import numpy as np, shapely
from shapely.geometry import Polygon, LineString, box

raw, out, pre = sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else 'city'
KZ = 110977.; LAT, LON = (36.7075, 119.125) if pre == 'city' else (37.108763, 119.179351); KX = 111320. * math.cos(math.radians(LAT)) if pre != 'city' else 89245.6
def load(f):
    p = os.path.join(raw, pre, f); return json.load(open(p))['elements'] if os.path.exists(p) else []
def xy(g): return [((p['lon'] - LON) * KX, -(p['lat'] - LAT) * KZ) for p in g if p]
# reach of a street in metres from its centre line, chance of shops in walk-ups along it
CLASS = {'primary': (52, .62), 'secondary': (42, .72), 'tertiary': (32, .8), 'residential': (22, .74), 'unclassified': (22, .66), 'living_street': (18, .7), 'pedestrian': (22, .9), 'trunk': (52, .4)}
SHUT = ('school', 'kindergarten', 'college', 'university', 'hospital', 'police', 'townhall', 'courthouse', 'prison', 'fire_station', 'place_of_worship', 'social_facility')
FILES = [pre + '-%s.json' % k for k in ('buildings', 'atlas', 'infill')]; D = [json.load(open(os.path.join(out, f))) for f in FILES]
rings, owner, sty, height = [], [], [], []
for b in [b for d in D for b in d]:
    if isinstance(b[4], list):
        r = np.array(b[4][0], float).reshape(-1, 2) / 10; a = (r[:, 0] * np.roll(r[:, 1], -1) - np.roll(r[:, 0], -1) * r[:, 1]).sum()
        rings.append(r if a > 0 else r[::-1]); height.append(b[1] / 10)
    else:
        X, Z, W, D_, a, H = b[1:7]; c, s = math.cos(a), math.sin(a); w, d = W / 20, D_ / 20
        rings.append(np.array([[X / 10 + u * c - v * s, Z / 10 + u * s + v * c] for u, v in ((-w, -d), (w, -d), (w, d), (-w, d))])); height.append(H / 10)
    sty.append(b[0]); owner.append((b, 7 if isinstance(b[4], list) else 9))
sty, height = np.array(sty), np.array(height); poly = np.array([Polygon(r) if len(r) > 2 else Polygon() for r in rings]); tree = shapely.STRtree(poly)
seg, cls = [], []
for e in load('roads.json'):
    t = e.get('tags') or {}; c = t.get('highway', '')
    if c not in CLASS or not e.get('geometry') or t.get('tunnel') == 'yes': continue
    p = xy(e['geometry'])
    for q in zip(p, p[1:]):
        if q[0] != q[1]: seg.append(LineString(q)); cls.append(c)
seg = np.array(seg); S = shapely.STRtree(seg); reach = np.array([CLASS[c][0] for c in cls]); odds = np.array([CLASS[c][1] for c in cls])
closed = []
for e in load('areas.json') + load('buildings.json'):
    t = e.get('tags') or {}; g = e.get('geometry')
    if not g or len(g) < 4: continue
    if t.get('amenity') in SHUT or t.get('landuse') in ('military', 'industrial', 'cemetery', 'religious') or t.get('leisure') == 'park' or any(k in t.get('name', '') for k in ('学院', '大学', '中学', '小学', '学校', '医院')):
        q = Polygon(xy(g)).buffer(0)
        if q.area > 400: closed.append(q)
shut = np.zeros(len(poly), bool); cen = shapely.centroid(poly)
if closed: shut[shapely.STRtree(cen).query(np.array(closed), predicate='contains')[1]] = True
pts = [xy([e])[0] if 'lat' in e else xy(e['geometry'])[0] for e in load('pois.json') + load('overture.json') if ('lat' in e or e.get('geometry')) and ((e.get('tags') or {}).get('shop') or (e.get('tags') or {}).get('amenity') in ('restaurant', 'fast_food', 'cafe', 'bank', 'pharmacy', 'bar'))]
P = shapely.STRtree(shapely.points(np.array(pts))) if pts else None
# candidate walls
bi, wi, M, N, L = [], [], [], [], []
area = shapely.area(poly); low = (sty == 9) & (height >= 3) & (height <= 4.2) & (area > 45) & (area < 900)      # single-storey houses on a street are shops as a rule
for k in np.nonzero(np.isin(sty, (0, 2, 4, 9)) & (height > 4.2) | low)[0]:
    r = rings[k]; d = np.roll(r, -1, 0) - r; l = np.hypot(*d.T)
    for j in np.nonzero(l >= 5)[0]:
        if j > 29: break
        bi.append(k); wi.append(j); M.append((r[j] + r[(j + 1) % len(r)]) / 2); N.append((d[j][1] / l[j], -d[j][0] / l[j])); L.append(l[j])
bi, wi, M, N, L = map(np.array, (bi, wi, M, N, L)); mp = shapely.points(M + N * .3)
q, s = S.query_nearest(mp, max_distance=52, all_matches=False); near = np.full(len(M), -1); near[q] = s; ok = near >= 0
foot = np.zeros((len(M), 2)); foot[ok] = shapely.get_coordinates(shapely.line_interpolate_point(seg[near[ok]], shapely.line_locate_point(seg[near[ok]], mp[ok]))); v = foot - M; dist = np.hypot(*v.T)
ok &= dist < np.where(near >= 0, reach[near], 0); ok &= (v * N).sum(1) > .6 * np.maximum(dist, .1); ok &= ~shut[bi]; ok &= ~low[bi] | (dist < np.where(near >= 0, reach[near], 0) * .62) & (L > 5.5)
idx = np.nonzero(ok)[0]; sight = shapely.linestrings(np.stack([M[idx] + N[idx] * .4, foot[idx]], 1)); a, b = tree.query(sight, predicate='intersects'); hid = np.zeros(len(idx), bool); hid[a[(b != bi[idx][a]) & (height[b] > 3)]] = True; ok[idx[hid]] = False
poi = np.zeros(len(M), bool)
if P is not None: a, b = P.query(mp, predicate='dwithin', distance=22); poi[a] = True
rnd = np.abs(np.sin(cen_x := shapely.get_x(cen) * 12.9898 + shapely.get_y(cen) * 78.233) * 43758.5453) % 1
chance = np.where(near >= 0, odds[near], 0) * np.select([sty[bi] == 4, sty[bi] == 2, sty[bi] == 9], [9, .85, .8], 1); ok &= poi | (rnd[bi] < chance)
mask = np.zeros(len(poly), int); np.bitwise_or.at(mask, bi[ok], 1 << wi[ok])
for k in np.nonzero((sty == 4) & (mask == 0) & ~shut)[0]:      # a mall away from the street still has one front
    r = rings[k]; l = np.hypot(*(np.roll(r, -1, 0) - r).T); mask[k] = 1 << int(l[:30].argmax())
lifted = 0
for k, (rec, n) in enumerate(owner):
    del rec[n:]
    if low[k] and mask[k]: rec[1 if n == 7 else 6] = 44; lifted += 1      # room for the sign board
    if sty[k] in (0, 2, 4, 9): rec += [None] * (n - len(rec)) + [int(mask[k])]
for name, recs in zip(FILES, D):
    with open(os.path.join(out, name), 'w') as f: f.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in recs) + '\n]\n')
print('single-storey shops', lifted, 'of', int(low.sum())); print('walls with shops', int(ok.sum()), 'on', int((mask > 0).sum()), 'of', int(np.isin(sty, (0, 2, 4, 9)).sum()), 'buildings; closed compounds', len(closed), 'mapped shops', len(pts))
