#!/usr/bin/env python3
"""The wide coast round the Bohai Eye: true shoreline, salt pans, reservoirs, main roads, wind turbines, pylons, tanks.

usage: build_coast.py RAW_DIR DATA_DIR      (run after build_city.py)
Writes DATA_DIR/binhai-coast.json:
  ["box", x0, z0, x1, z1]             metres, the area these records cover
  ["land", tx, tz, [[kind, verts, idx], ...]]   ground tiles, like city-ground.json
  ["turbine", x, z] ["pylon", x, z] ["power", x, z, ...] ["tank", x, z, r]   from OpenStreetMap, decimetres
  ["shed", x, z, w, d, a, h]          sheds placed by rule inside mapped industrial land
"""
import json, math, os, sys, collections
import shapely
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union, polygonize, linemerge
from shapely.strtree import STRtree
from shapely.prepared import prep
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_city import make, polys, lines, h01, q, obb, tri

LA, LO = 37.108763, 119.179351
KX, KZ = 111319.5 * math.cos(math.radians(LA)), 110977.0
KIND = dict(farm=0, asphalt=4, grass=2, industrial=11, salt=15)
WIDE = box(-22000, -22500, 26000, 13500); STEP = 4000


def load(f): return json.load(open(f))['elements']
def pt(p): return ((p['lon'] - LO) * KX, -(p['lat'] - LA) * KZ)
def line(e): return [pt(p) for p in e.get('geometry') or [] if p]


def poly(e):
    if e['type'] == 'way':
        l = line(e); return make(Polygon(l)) if len(l) > 3 and l[0] == l[-1] else None
    ways = {'outer': [], 'inner': []}
    for m in e.get('members', []):
        l = [pt(p) for p in m.get('geometry') or [] if p]
        if len(l) > 1: ways['inner' if m.get('role') == 'inner' else 'outer'].append(LineString(l))
    out = [make(p) for p in polygonize(unary_union(ways['outer']))] if ways['outer'] else []
    if not out: return None
    g = unary_union(out); inn = [make(p) for p in polygonize(unary_union(ways['inner']))] if ways['inner'] else []
    return make(g.difference(unary_union(inn)) if inn else g)


def main(raw, data):
    W, X = load(os.path.join(raw, 'coast', 'wide.json')), load(os.path.join(raw, 'coast', 'power.json'))
    ext = next(r for r in json.load(open(os.path.join(data, 'binhai-network.json'))) if r[0] == 'ext'); inner = box(*[v / 10 for v in ext[1:]])
    # ---- shoreline: cut the box along the coastline, then ask each piece which side it lies on (land is on the left of the way)
    coast = [LineString(line(e)) for e in W if e.get('tags', {}).get('natural') == 'coastline' and len(line(e)) > 1]
    parts = list(polygonize(unary_union([c.intersection(WIDE) for c in coast] + [WIDE.exterior]))); score = [0.] * len(parts); T = STRtree(parts)
    for c in coast:
        P = list(c.coords)
        for (x0, z0), (x1, z1) in zip(P, P[1:]):
            L = math.dist((x0, z0), (x1, z1))
            if L < 1: continue
            for s in (1, -1):       # z points south, so "left of travel" is (dz, -dx)
                p = Point((x0 + x1) / 2 + s * (z1 - z0) / L * .4, (z0 + z1) / 2 - s * (x1 - x0) / L * .4)
                for i in T.query(p):
                    if parts[i].contains(p): score[i] += s * L
    land = make(unary_union([p for p, s in zip(parts, score) if s > 0])); print('pieces', len(parts), 'land km2', round(land.area / 1e6), 'of', round(WIDE.area / 1e6))
    A = collections.defaultdict(list)
    for e in W:
        t = e.get('tags', {}); k = 'water' if t.get('natural') == 'water' else 'salt' if t.get('landuse') in ('salt_pond', 'aquaculture', 'basin') else 'industrial' if t.get('landuse') in ('industrial', 'port', 'harbour') else 'wet' if t.get('natural') == 'wetland' else None
        if not k: continue
        try: p = poly(e)
        except Exception as ex: print('skip', e['id'], ex); continue
        if p is not None and p.area > 6000: A[k].append(make(p.simplify(4)))
    rivers = [LineString(line(e)).buffer(28 if e['tags']['waterway'] == 'river' else 11, cap_style=2, quad_segs=2) for e in W if e.get('tags', {}).get('waterway') in ('river', 'canal') and len(line(e)) > 1 and e['tags'].get('tunnel') is None]
    RW = dict(motorway=13, trunk=11, primary=10, secondary=8); roads = [LineString(line(e)).buffer(RW.get(e['tags']['highway'], 5), cap_style=2, quad_segs=1) for e in W if e.get('tags', {}).get('highway') and len(line(e)) > 1]
    U = {k: make(unary_union(v)) for k, v in A.items()}; water = make(unary_union([U['water']] + rivers)); road = make(unary_union(roads).simplify(1))
    zone = make(land.simplify(3).difference(inner)); dry = make(zone.difference(water)); road = make(road.intersection(zone))
    layers = [('farm', make(unary_union([dry, road]))), ('grass', make(U.get('wet', Polygon()).intersection(dry))), ('industrial', make(U['industrial'].intersection(dry))), ('salt', make(U['salt'].intersection(dry))), ('asphalt', road)]
    out = [['box', *map(int, WIDE.bounds)]]; nv_ = 0; x0, z0, x1, z1 = map(int, WIDE.bounds)
    for tx in range(math.floor(x0 / STEP), math.ceil(x1 / STEP)):
        for tz in range(math.floor(z0 / STEP), math.ceil(z1 / STEP)):
            L = []
            for name, g in layers:
                vs, ix, nv = [], [], 0
                for p in polys(shapely.clip_by_rect(g, tx * STEP, tz * STEP, (tx + 1) * STEP, (tz + 1) * STEP)):
                    for pp in polys(make(p.simplify(2))):
                        if pp.area < 60: continue
                        v, i = tri(pp)
                        if not len(i): continue
                        for a in v: vs += [q(a[0] - tx * STEP), q(a[1] - tz * STEP)]
                        ix += [int(k) + nv for k in i]; nv += len(v)
                if ix: L.append([KIND[name], vs, ix]); nv_ += nv
            if L: out.append(['land', tx * STEP // 1000, tz * STEP // 1000, L])
    print('tiles', len(out) - 1, 'verts', nv_)
    # ---- energy: every turbine and pylon that is mapped
    n = collections.Counter(); old = [(r[1] / 10, r[2] / 10) for r in json.load(open(os.path.join(data, 'binhai-network.json'))) if r[0] == 'pylon']
    for e in X:
        t = e.get('tags', {})
        if t.get('generator:source') == 'wind': x, z = pt(e); out.append(['turbine', q(x), q(z)]); n['turbine'] += 1
        elif t.get('power') == 'tower':
            x, z = pt(e)
            if not any(math.dist((x, z), o) < 5 for o in old): out.append(['pylon', q(x), q(z)]); n['pylon'] += 1
        elif t.get('power') == 'line': out.append(['power', *[q(v) for p in line(e) for v in p]]); n['line'] += 1
        elif t.get('man_made') == 'storage_tank':
            p = poly(e)
            if p is not None and not p.is_empty: c = p.centroid; out.append(['tank', q(c.x), q(c.y), q(math.sqrt(p.area / math.pi))]); n['tank'] += 1
    # ---- sheds inside industrial land, by rule
    busy = make(unary_union([road.buffer(9), water, inner, U['salt']] + [Point(r[1] / 10, r[2] / 10).buffer(r[3] / 10 + 14) for r in out if r[0] == 'tank'])); pb = prep(busy)
    for e, p in ((e, poly(e)) for e in W if e.get('tags', {}).get('landuse') == 'industrial'):
        if p is None or p.is_empty or p.area < 5000: continue
        for part in polys(p.buffer(-12)):
            o = obb(part)
            if not o or math.hypot(o[0], o[1]) > 17000: continue
            cx, cz, w, d, a = o; r = h01(e['id']); sw, sd = 46 + 50 * r, 20 + 14 * h01(e['id'], 1); ca, sa = math.cos(a), math.sin(a); pp = prep(part); k = 0
            for i in range(int(w / (sw + 16)) + 1):
                for j in range(int(d / (sd + 15)) + 1):
                    u, v = -w / 2 + sw / 2 + i * (sw + 16), -d / 2 + sd / 2 + j * (sd + 15); x, z = cx + u * ca - v * sa, cz + u * sa + v * ca
                    if h01(e['id'], i, j) > .62 or k > 36: continue
                    b = Polygon([(x + s * sw / 2 * ca - t * sd / 2 * sa, z + s * sw / 2 * sa + t * sd / 2 * ca) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
                    if pp.contains(b) and not pb.intersects(b): out.append(['shed', q(x), q(z), q(sw), q(sd), round(a, 3), q(8 + 5 * h01(i, j, e['id']))]); k += 1; n['shed'] += 1
    fn = os.path.join(data, 'binhai-coast.json')
    with open(fn, 'w') as f: f.write('[\n' + ',\n'.join(json.dumps(r, separators=(',', ':')) for r in out) + '\n]\n')
    print(dict(n), os.path.getsize(fn) // 1024, 'KB')


if __name__ == '__main__': main(sys.argv[1], sys.argv[2])
