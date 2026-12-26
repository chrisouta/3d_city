#!/usr/bin/env python3
"""Street-level layer: bus stops, street-name signs, lane arrows, walls and gates, benches, bikes, parked cars.

usage: build_street.py RAW_DIR DATA_DIR      (run after build_city.py; reads its building files)
Writes DATA_DIR/city-street.json: a list of strings first, then one record per object.
Bus stops, road names and compound names come from OpenStreetMap. Everything else is placed by rule.
"""
import json, math, os, re, sys, random, collections
import numpy as np
import shapely, shapely.ops
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union
from shapely.strtree import STRtree
from shapely.prepared import prep
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import crossings
from build_city import City, ROAD_W, PATHS, MAJOR, make, polys, lines, h01, q, obb

KINDS = ['bin', 'bench', 'bikes', 'scooters', 'cabinet', 'hydrant', 'planter', 'light', 'kiosk', 'cart', 'post', 'bollards', 'charger', 'gym', 'play', 'shelter', 'street', 'gantry']
K = {k: i for i, k in enumerate(KINDS)}
PRECINCT = [box(-2322, -824, -2224, -734), box(-2362, -905, -2288, -822), box(2560, 440, 3110, 900), box(2300, -1110, 2800, -370), box(-1500, 370, -1330, 460), box(-1830, -780, -1690, -660),
            box(2590, -110, 2920, 175), box(-3110, 1080, -2780, 1470), box(-5760, -2590, -5290, -2200), box(-1790, -130, -1670, -30), box(7900, -5900, 8250, -5450), box(-1960, -790, -1860, -700),
            box(2600, 185, 2925, 470), Point(-1455, 222).buffer(72),
            box(7110, -1745, 7340, -1500), box(-920, 5065, -640, 5345), box(-2642, -838, -2600, -726), Point(-2308, 3290).buffer(40), box(-2500, -745, -2392, -733), box(-2822, 1050, -2784, 1074)] + [Point(x, z).buffer(9) for x, z in ((174, 660), (4211, 4219), (-1909, -2560), (-174, -1903), (7103, -48), (2490, 6186))]


class Bins:                       # fast "is this spot free" test against many polygons
    def __init__(s, geoms): s.g = [g for g in geoms if not g.is_empty]; s.t = STRtree(s.g)
    def hit(s, p): return any(s.g[i].intersects(p) for i in s.t.query(p))


def tiles(g, ext, step=500):
    x0, z0, x1, z1 = ext.bounds; o = []
    for a in range(math.floor(x0 / step), math.ceil(x1 / step)):
        for b in range(math.floor(z0 / step), math.ceil(z1 / step)):
            c = shapely.clip_by_rect(g, a * step, b * step, (a + 1) * step, (b + 1) * step)
            if not c.is_empty: o.append(make(c))
    return o


def main(raw, data):
    C = City(os.path.join(raw, 'city'), (36.64, 119.02, 36.79, 119.26), (36.7075, 119.125), 7, True); rng = random.Random(23)
    R, A, X, POI = [C.load(f) for f in ('roads.json', 'areas.json', 'extra.json', 'pois.json')]
    if os.path.exists(os.path.join(raw, 'city', 'overture.json')): POI = POI + C.load('overture.json')      # chain shops the map lacks, tools/overture_places.py
    ways = []
    for e in R:
        t = e['tags']; h = t.get('highway'); l = C.line(e['geometry']) if e.get('geometry') else []
        if len(l) < 2 or t.get('area') == 'yes' or h not in ROAD_W and h not in PATHS or t.get('tunnel'): continue
        one = t.get('oneway') in ('yes', '1', 'true') or h == 'motorway'
        if h in ROAD_W:
            c = ROAD_W[h]; w = c[0] if one else c[1]
            try: n = int(t.get('lanes', '0'))
            except ValueError: n = 0
            if n and h in MAJOR: w = max(6.5, n * 3.5 + 1.5)
            if h == 'motorway' and t.get('ref') == 'G20': w = 16.8
            sw = c[2]
        else: w, sw = PATHS[h], 0
        ways.append(dict(h=h, l=l, ls=LineString(l), w=w, sw=sw, one=one, nm=t.get('name', ''), br=t.get('bridge') not in (None, 'no'), id=e['id']))
    cf = os.path.join(raw, 'city', 'carriage.json'); CS = json.load(open(cf)) if os.path.exists(cf) else dict(ways={}, rails=[], fill=[], median=[])      # true cross-sections, written by build_city.py
    pts = lambda r: [(r[i] / 10, r[i + 1] / 10) for i in range(0, len(r) - 1, 2)]; area_ = lambda L: [make(Polygon(pts(g[0]), [pts(h) for h in g[1:] if len(h) > 7])) for g in L if len(g[0]) > 7]
    for w in ways:
        c = CS['ways'].get(str(w['id'])); w['cs'] = c[1] if c else 0
        if c: w['w'] = c[0] / 10; w['ls'] = LineString(pts(c[2])) if c[2] else w['ls']
    veh = [w for w in ways if w['h'] in ROAD_W]
    asphalt = make(unary_union([w['ls'].buffer(w['w'] / 2, cap_style=1, quad_segs=3) for w in veh] + area_(CS['fill']))); print('asphalt')
    paths = make(unary_union([w['ls'].buffer(w['w'] / 2 + .8, cap_style=1, quad_segs=2) for w in ways if w['h'] in PATHS]))
    blds = []
    B_, I_ = json.load(open(os.path.join(data, 'city-buildings.json'))), json.load(open(os.path.join(data, 'city-infill.json')))
    for b in json.load(open(os.path.join(data, 'city-atlas.json'))): (B_ if isinstance(b[4], list) else I_).append(b)          # traced outlines and boxes
    for b in B_:
        r = b[4][0]; blds.append(make(Polygon([(r[i] / 10, r[i + 1] / 10) for i in range(0, len(r), 2)])))
    slabs = []
    for st, x, z, w, d, a, h in (b[:7] for b in I_):
        c, s = math.cos(a), math.sin(a); W, D = w / 20, d / 20; P = Polygon([(x / 10 + u * W * c - v * D * s, z / 10 + u * W * s + v * D * c) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]); blds.append(P); slabs.append((st, x / 10, z / 10, w / 10, d / 10, a, P))
    water = make(unary_union([p for p in (C.poly(e) for e in A if e['tags'].get('natural') == 'water') if p is not None]))
    rail = make(unary_union([LineString(C.line(e['geometry'])).buffer(5) for e in R if e['tags'].get('railway') in ('rail', 'disused') and len(e['geometry']) > 1]))
    road_t, solid = Bins(tiles(asphalt, C.ext)), Bins(blds + PRECINCT + ([Polygon([(r[i], r[i + 1]) for i in range(0, len(r), 2)]) for r in json.load(open(os.path.join(raw, "drawn.json")))] if os.path.exists(os.path.join(raw, "drawn.json")) else []) + [g for b in crossings.footbridges(R, C.line) for g in crossings.footprint(b)] + tiles(water, C.ext) + tiles(rail, C.ext)); print('indexes')
    core = lambda x, z, r: math.hypot(x, z) < r

    names, ids = [], {}
    def nid(s, cap=430):
        if s not in ids:
            if len(names) >= cap: return -1
            ids[s] = len(names); names.append(s)
        return ids[s]
    out = []; used = collections.defaultdict(list)
    def clear(x, z, r):            # keep props apart from each other
        a, b = int(x // 20), int(z // 20)
        return not any((x - X) ** 2 + (z - Z) ** 2 < (r + s) ** 2 for i in (a - 1, a, a + 1) for j in (b - 1, b, b + 1) for X, Z, s in used[i, j])
    def put(kind, x, z, a, r, *more, force=False):
        p = Point(x, z)
        if not C.ext.contains(p) or not force and (not clear(x, z, r) or road_t.hit(p.buffer(min(r, 1.2), quad_segs=2)) or solid.hit(p.buffer(r + .4, quad_segs=2))): return False
        used[int(x // 20), int(z // 20)].append((x, z, r)); out.append([K[kind], q(x), q(z), round((a + math.pi) % (2 * math.pi) - math.pi, 2), *more]); return True

    major = [w for w in veh if w['h'] in MAJOR and not w['h'].endswith('_link') and w['h'] != 'motorway' and not w['br']]
    # ---------------------------------------------------------------- bus stops, snapped to the kerb of the nearest street
    mt = STRtree([w['ls'] for w in major]); stops = 0
    for e in POI + X:
        t = e['tags']
        if t.get('highway') != 'bus_stop' and t.get('public_transport') != 'platform' or 'lat' not in e: continue
        x, z = C.pt(e['lat'], e['lon']); p = Point(x, z); i = mt.nearest(p); w = major[i]
        if w['ls'].distance(p) > 45: continue
        s = w['ls'].project(p); a, b = w['ls'].interpolate(max(0, s - 1)), w['ls'].interpolate(min(w['ls'].length, s + 1)); d = math.dist((a.x, a.y), (b.x, b.y)) or 1; dx, dz = (b.x - a.x) / d, (b.y - a.y) / d
        side = 1 if w['one'] or (x - a.x) * -dz + (z - a.y) * dx >= 0 else -1; c = w['ls'].interpolate(s); off = w['w'] / 2 + 2.9
        nm = t.get('name', '').split('(')[0].split('（')[0].strip(); nm = '' if nm in ('公交车站',) else nm
        X_, Z_ = c.x - dz * off * side, c.y + dx * off * side
        if any(o[0] == K['shelter'] and math.hypot(o[1] / 10 - X_, o[2] / 10 - Z_) < 28 for o in out): continue
        if put('shelter', X_, Z_, math.atan2(dz, dx) + (0 if side > 0 else math.pi), 3.4, nid(nm) if nm else -1): stops += 1
    print('bus shelters', stops)

    # ---------------------------------------------------------------- junctions: street-name blades, direction boards, stop lines, arrows
    key = lambda p: (round(p[0], 1), round(p[1], 1)); nodes = collections.defaultdict(list)
    for w in major:
        for i, p in enumerate(w['l']): nodes[key(p)].append((w, i))
    marks = []; ng = 0; vr = [w for w in ways if w['h'] in ROAD_W]; vrt = STRtree([w['ls'] for w in vr]); inroad = lambda x, z: any(vr[i]['ls'].distance(Point(x, z)) < vr[i]['w'] / 2 - .2 for i in vrt.query(Point(x, z).buffer(20)))      # posts stay out of the carriageways
    for k, L in sorted(nodes.items(), key=lambda kv: math.hypot(*kv[0])):
        nm = {w['nm'] for w, _ in L if w['nm']}
        if len(nm) < 2: continue
        for w, i in L:
            others = [o for o, _ in L if o['nm'] != w['nm']]
            if not others or not w['nm']: continue
            wb = max(o['w'] for o in others); cross = max(others, key=lambda o: o['w'])['nm']
            for sg in (1, -1):       # sg = 1: leaving along the way, -1: against it
                j = i + sg
                if not 0 <= j < len(w['l']): continue
                s0 = w['ls'].project(Point(w['l'][i])); a = w['ls'].interpolate(s0 + sg * (wb / 2 + 5)); b = w['ls'].interpolate(s0 + sg * (wb / 2 + 7))
                if a.distance(b) < .5: continue
                d = a.distance(b); dx, dz = (b.x - a.x) / d, (b.y - a.y) / d        # pointing away from the junction
                if core(*k, 5200):
                    off = w['w'] / 2 + 2.4; ii = nid(w['nm'])
                    if ii >= 0 and not inroad(a.x - dz * off, a.y + dx * off): put('street', a.x - dz * off, a.y + dx * off, math.atan2(dz, dx), .5, ii)
                # approaching traffic keeps right: direction towards the junction is (-dx, -dz)
                if w['one'] and sg > 0: continue
                far = w['ls'].interpolate(s0 + sg * (wb / 2 + 62))
                if w['h'] in ('primary', 'trunk', 'secondary') and cross and core(*k, 6000) and abs(w['ls'].project(far) - s0) > 58:
                    off = w['w'] / 2 + 1 - 6.7; gx, gz = far.x + dz * off, far.y - dx * off; i1, i2 = nid(cross), nid(w['nm'])
                    if i1 >= 0 and i2 >= 0 and clear(gx, gz, 6) and not inroad(far.x + dz * (w['w'] / 2 + 1), far.y - dx * (w['w'] / 2 + 1)): put('gantry', gx, gz, math.atan2(dx, -dz), 3, i1, i2, force=True); ng += 1
                e = w['ls'].interpolate(s0 + sg * (w['w'] * .2 + wb / 2 + 13))
                if abs(w['ls'].project(e) - s0) < wb / 2 + 11: continue
                n = max(1, round((w['w'] - 1.5) / 3.6)) if w['one'] else max(1, round(w['w'] / 7.4))
                marks.append(['stop', q(e.x), q(e.y), round(math.atan2(-dz, -dx), 3), q(w['w']), n, int(w['one'])])
    print('street signs', sum(o[0] == K['street'] for o in out), 'gantries', ng, 'approaches', len(marks))

    # ---------------------------------------------------------------- pavement furniture along the main streets
    W8 = [('bin', 12), ('bench', 9), ('bikes', 13), ('scooters', 14), ('cabinet', 8), ('hydrant', 8), ('planter', 9), ('light', 7), ('kiosk', 2), ('cart', 5), ('post', 2), ('bollards', 7), ('charger', 3)]
    pick = [k for k, n in W8 for _ in range(n)]; RAD = dict(bin=.8, bench=1, bikes=2.4, scooters=3, cabinet=.9, hydrant=.4, planter=1.5, light=.9, kiosk=2, cart=1.4, post=.4, bollards=.4, charger=.5)
    for w in major:
        c = w['ls'].centroid; far = math.hypot(c.x, c.y)
        if w['sw'] < 3 or far > 7000 or w['cs'] & 2: continue
        step = {'primary': 11, 'trunk': 12, 'secondary': 11, 'tertiary': 13}.get(w['h'], 24) * (2.1 if far > 5200 else 1); d = step
        while d < w['ls'].length - 4:
            for side in ((1,) if w['one'] else (1, -1)):
                if rng.random() > (.62 if far < 3600 else .34): continue
                k = rng.choice(pick); a, b = w['ls'].interpolate(d), w['ls'].interpolate(d + 1); L = a.distance(b) or 1; dx, dz = (b.x - a.x) / L, (b.y - a.y) / L; off = w['w'] / 2 + (w['sw'] * .5 if k not in ('bollards', 'hydrant') else .8) + (.5 if k in ('kiosk', 'cart') else 0)
                put(k, a.x - dz * off * side, a.y + dx * off * side, math.atan2(dz, dx) + (0 if side > 0 else math.pi), RAD[k])
            d += step
    print('pavement', len(out))

    # ---------------------------------------------------------------- yellow tactile strips along the pavements of the main streets
    tact = []
    for w in major:
        c = w['ls'].centroid
        if w['sw'] < 2 or w['cs'] & 2 or w['h'] not in ('primary', 'secondary', 'tertiary', 'trunk') or math.hypot(c.x, c.y) > 5200 or w['ls'].length < 30: continue
        for side in ((1,) if w['one'] else (1, -1)):
            l = w['ls'].simplify(.4).parallel_offset(w['w'] / 2 + w['sw'] * .62, 'right' if side < 0 else 'left', join_style=2)
            for k in lines(l):
                b = k.buffer(1); bad = [road_t.g[i] for i in road_t.t.query(b)] + [solid.g[i] for i in solid.t.query(b)]
                k = k.difference(unary_union(bad).buffer(.5, quad_segs=2)) if bad else k
                for g in lines(k):
                    if g.length > 12: tact.append(['tact', *[q(v) for p in g.simplify(.3).coords for v in p]])
    print('tactile', len(tact), round(sum(len(t) for t in tact) / 2), 'points')
    # ---------------------------------------------------------------- hedges down the planted medians
    maj = [w for w in veh if w['h'] in MAJOR and not w['br']]; mu = make(unary_union([w['ls'].buffer(w['w'] / 2, cap_style=1, quad_segs=3) for w in maj])); med = make(mu.buffer(5.5, quad_segs=2).buffer(-5.7, quad_segs=2)).difference(asphalt.buffer(.4)); hedges = []
    if CS['median']: med = make(unary_union(area_(CS['median'])))
    for p in polys(med):
        c = p.centroid
        if p.area < 60 or math.hypot(c.x, c.y) > 6500: continue
        inner = make(p.buffer(-.95).simplify(.5)); 
        for pp in polys(inner):
            if pp.area < 4: continue
            for l in lines(LineString(pp.exterior.coords)):
                if l.length > 6: hedges.append(['fence', 3] + [q(v) for k in l.coords for v in k])
    print('hedges', len(hedges))
    # clipped hedges behind the kerb, the street trees stand in them; only where the satellite sees green
    import atlas; gg = atlas.Grid(raw, 'green'); nh = 0; shel = STRtree([Point(o[1] / 10, o[2] / 10) for o in out if o[0] == K['shelter']])
    for w in major:
        c = w['ls'].centroid
        if w['sw'] < 3 or w['cs'] & 2 or math.hypot(c.x, c.y) > 5600 or w['ls'].length < 40: continue
        for side in ((1,) if w['one'] else (1, -1)):
            for k in lines(w['ls'].simplify(.4).parallel_offset(w['w'] / 2 + 1.35, 'right' if side < 0 else 'left', join_style=2)):
                d = 9
                while d + 20 < k.length - 6:
                    g = shapely.ops.substring(k, d, d + 19); d += 24; m = g.interpolate(.5, True)
                    if gg.at(m.x, m.y) < .22 or len(shel.query(m.buffer(15))) or any(road_t.g[i].intersects(g.buffer(.7)) for i in road_t.t.query(g)) or solid.hit(g): continue
                    hedges.append(['fence', 3] + [q(v) for p in g.simplify(.3).coords for v in p]); nh += 1
    print('hedges along the kerb', nh)
    # white and green railings down the middle of undivided main streets, open at junctions
    mt = STRtree([w['ls'] for w in major]); rails = 0; zb = [Point(z[0] / 10, z[1] / 10).buffer(4.5, quad_segs=2) for z in CS.get('zebra', [])]; zt = STRtree(zb)
    for w in major:
        c = w['ls'].centroid
        if w['one'] or w['w'] < 10 or w['h'] not in ('primary', 'secondary', 'tertiary', 'trunk') or math.hypot(c.x, c.y) > 5200 or w['ls'].length < 30: continue
        cut = [major[i]['ls'].buffer(major[i]['w'] / 2 + 15, quad_segs=2) for i in mt.query(w['ls']) if major[i]['nm'] != w['nm'] and major[i]['ls'].intersects(w['ls'])] + [zb[i] for i in zt.query(w['ls'])]
        for l in lines(w['ls'].simplify(.3).difference(unary_union(cut)) if cut else w['ls'].simplify(.3)):
            if l.length > 24: hedges.append(['fence', 4] + [q(v) for k in l.coords for v in k]); rails += l.length
    for r in CS['rails']:
        if math.hypot(r[1], r[2]) < 75000: hedges.append(['fence'] + r)
    # pond edges: boulders and reeds; motorway: steel guard rails, clipped evergreens in the median
    N_ = json.load(open(os.path.join(data, 'city-network.json')))
    for r in N_:
        if r[0] == 'pond': hedges.append(['fence', 7] + r[1:])
        if r[0] == 'bank':       # reeds along the sloping banks outside the centre
            k_ = {50: 10, 25: 11}.get(r[1], 12); P_ = [(r[i], r[i + 1]) for i in range(2, len(r) - 1, 2)]; run = []
            for p_ in P_ + [None]:
                if p_ and math.hypot(p_[0] / 10 + 700, p_[1] / 10) >= 4300: run.append(p_); continue
                if len(run) > 1: hedges.append(['fence', k_] + [v for q_ in run for v in q_])
                run = []
    mw = [w for w in ways if w['h'] == 'motorway' and not w['br']]; mu = [w['ls'].buffer(w['w'] / 2, cap_style=2) for w in mw]; mt_ = STRtree(mu) if mu else None; gr = 0; done_ = set()
    lk = STRtree([w['ls'] for w in ways if w['h'].endswith('_link')]); lkw = [w['ls'] for w in ways if w['h'].endswith('_link')]
    for w in mw:
        hw = w['w'] / 2
        for side in ('left', 'right'):
            k = w['ls'].simplify(.3).parallel_offset(hw + .55, side, join_style=2); cut = [lkw[i].buffer(6) for i in lk.query(k)]
            for l in lines(k.difference(unary_union(cut)) if cut else k):
                if l.length > 12: hedges.append(['fence', 8] + [q(v) for c in l.coords for v in c]); gr += l.length
        k = w['ls'].simplify(.3).parallel_offset(hw + 1.6, 'right', join_style=2)      # z runs south, so shapely's right is the left of the traffic: the median
        for l in lines(k):
            if l.length < 12 or any(mu[i].intersects(l) for i in mt_.query(l)): continue
            c_ = [(round(p.x / 2.4), round(p.y / 2.4)) for p in (l.interpolate(d) for d in range(0, int(l.length), 5))]
            if sum(1 for a in c_ if any((a[0] + i, a[1] + j) in done_ for i in (-1, 0, 1) for j in (-1, 0, 1))) > len(c_) / 2: continue
            done_.update(c_); hedges.append(['fence', 9] + [q(v) for c in l.coords for v in c])
    print('guard rails', round(gr), 'm', 'pond edges', sum(1 for h in hedges if h[1] == 7))
    print('street railings', round(rails), 'm', 'avenue rails', len(CS['rails']))

    # ---------------------------------------------------------------- compounds: walls with railings, gates where a lane crosses, exercise corners
    small = [w for w in ways if w['h'] in ROAD_W]; st = STRtree([w['ls'] for w in small]); fence, gates = [], []
    opening = make(unary_union([w['ls'].buffer(w['w'] / 2 + w['sw'] + .6, cap_style=2, quad_segs=2) for w in veh] + [paths, rail])); otiles = tiles(opening, C.ext, 250); ot = STRtree(otiles)
    fd = os.path.join(raw, 'drawn.json'); hand = [Polygon([(r[i], r[i + 1]) for i in range(0, len(r), 2)]).buffer(.3) for r in json.load(open(fd))] if os.path.exists(fd) else []; hdt = STRtree(hand)      # gates and houses drawn by hand interrupt the fence
    for e in A:
        t = e['tags']; res = t.get('landuse') == 'residential'; sch = t.get('amenity') in ('school', 'kindergarten', 'college', 'university', 'hospital'); ind = t.get('landuse') == 'industrial'
        if e['type'] == 'node' or not (res or sch or ind) or '村' in t.get('name', ''): continue
        p = C.poly(e)
        if p is None: continue
        p = make(p.intersection(C.ext))
        for pp in polys(p):
            if pp.area < 3000: continue
            c = pp.centroid; far = math.hypot(c.x, c.y)
            if far < 7500:
                ring = LineString(pp.exterior.coords).simplify(.6); near = [otiles[i] for i in ot.query(ring)] + [solid.g[i].buffer(.5) for i in solid.t.query(ring)] + [hand[i] for i in hdt.query(ring)]
                left = ring.difference(unary_union(near)) if near else ring
                for l in lines(left):
                    if l.length > 5: fence.append([0 if res else 1 if sch else 2] + [q(v) for k in l.simplify(.3).coords for v in k])
                ng = 0
                for i in st.query(ring):
                    w = small[i]
                    if w['h'] not in ('service', 'residential', 'unclassified', 'living_street') or ng > 3: continue
                    x = w['ls'].intersection(ring)
                    for pt in ([x] if x.geom_type == 'Point' else getattr(x, 'geoms', [])):
                        if pt.geom_type != 'Point' or solid.hit(pt.buffer(2)) or len(hdt.query(pt.buffer(9), predicate='intersects')): continue      # a gate drawn by hand stands here
                        s = w['ls'].project(pt); a, b = w['ls'].interpolate(max(0, s - 1)), w['ls'].interpolate(min(w['ls'].length, s + 1)); g = math.atan2(b.y - a.y, b.x - a.x); inside = pp.contains(Point(pt.x + math.cos(g) * 4, pt.y + math.sin(g) * 4))
                        if not inside: g += math.pi
                        if any(math.hypot(o[1] / 10 - pt.x, o[2] / 10 - pt.y) < 30 for o in gates[-40:]): continue
                        nm = t.get('name', ''); gates.append(['gate', q(pt.x), q(pt.y), round(g, 2), q(w['w']), nid(nm, 500) if nm and len(nm) < 12 and far < 4000 else -1]); ng += 1; break
            if res and pp.area > 6000 or sch and pp.area > 9000:
                pr = prep(pp); x0, z0, x1, z1 = pp.bounds; goal = 1 + int(pp.area > 40000)
                for _ in range(40):
                    x, z = rng.uniform(x0, x1), rng.uniform(z0, z1)
                    if pr.contains(Point(x, z).buffer(6)) and put(rng.choice(['gym', 'play']), x, z, rng.random() * 6.28, 5): goal -= 1
                    if goal < 1: break
    print('fences', len(fence), 'gates', len(gates), 'names', len(names))

    # ---------------------------------------------------------------- cars and scooters beside houses and offices
    cars = []; busy = set()
    for st_, x, z, w, d, a, P in slabs:
        if st_ not in (0, 1, 2, 3, 6) or math.hypot(x, z) > 5600: continue
        c, s = math.cos(a), math.sin(a); side = 1 if h01(x, z) < .5 else -1; off = d / 2 + (4.4 if st_ else 3.6); u = -w / 2 + 2; run = False
        while u < w / 2 - 2:
            run = rng.random() < (.86 if run else .13 if math.hypot(x, z) < 3500 else .07)          # cars stand in groups
            if run and rng.random() < .85:
                X_, Z_ = x + u * c - side * off * s, z + u * s + side * off * c; pt = Point(X_, Z_); k = (round(X_ / 2.4), round(Z_ / 2.4))
                if k not in busy and not solid.hit(pt.buffer(2.2, quad_segs=2)): busy.add(k); cars.append(['pcar', q(X_), q(Z_), round(a + math.pi / 2 + (0 if rng.random() < .7 else math.pi), 2)])
            u += 2.7
        if st_ in (0, 1) and math.hypot(x, z) < 5500 and rng.random() < .55: put('scooters' if rng.random() < .75 else 'bin', x + (w / 2 - 6) * c + side * (d / 2 + 2.4) * s, z + (w / 2 - 6) * s - side * (d / 2 + 2.4) * c, a, 2.6)
    # cars waiting along quiet streets, half on the pavement as in the photographs: rows with first place, direction, number and how full
    dens = collections.Counter(); kerb = []; spots, own = [], []
    for st_, x, z, w, d, a, P in slabs: dens[int(x // 120), int(z // 120)] += w * d / 14400
    for wi, w in enumerate(veh):
        if w['h'] not in ('residential', 'unclassified', 'living_street') or w['br'] or w['w'] < 5: continue
        c = w['ls'].centroid
        if math.hypot(c.x, c.y) > 6500: continue
        L_ = w['ls'].simplify(.5); run = 0; T = L_.length; h = h01(w['nm'] or w['id'], len(w['nm'])); cs_ = list(L_.coords)
        for i in range(len(cs_) - 1):
            (ax, az), (bx, bz) = cs_[i][:2], cs_[i + 1][:2]; L = math.hypot(bx - ax, bz - az); s0, s1 = max(0, 9 - run), min(L, T - 9 - run); run += L; n = int((s1 - s0) / 5.9)
            if n < 1: continue
            dx, dz = (bx - ax) / L, (bz - az) / L
            for side in (1, -1):
                off = side * (w['w'] / 2 - .3); fd = min(1, dens[int((ax + bx) / 2 // 120), int((az + bz) / 2 // 120)] / .16); f = (.16 + .6 * h) * fd * (1 if (side > 0) == (h * 7 % 1 < .5) or h > .6 else .3)
                if f < .06: continue
                a = math.atan2(dz, dx) if side > 0 else math.atan2(-dz, -dx); own.append([wi, a, round(100 * f), len(spots), n]); r = range(n) if side > 0 else range(n - 1, -1, -1)
                spots += [(ax + dx * (s0 + 5.9 * (k + .5)) - dz * off, az + dz * (s0 + 5.9 * (k + .5)) + dx * off) for k in r]
    if spots:
        pt = shapely.points(spots); hit = np.zeros(len(pt), bool); vt = STRtree([w['ls'] for w in veh]); of = np.repeat([o[0] for o in own], [o[4] for o in own]); i, j = vt.query(pt, predicate='dwithin', distance=7.2); hit[i[j != of[i]]] = True
        bt = STRtree(solid.g); hit[bt.query(shapely.buffer(pt, 1.3, quad_segs=1), predicate='intersects')[0]] = True
        for wi, a, f, k0, n in own:
            k = 0
            while k < n:
                e = k
                while e < n and not hit[k0 + e]: e += 1
                if e > k: kerb.append(['kerb', q(spots[k0 + k][0]), q(spots[k0 + k][1]), round(a * 1000), e - k, f])
                k = e + 1
    print('kerb rows', len(kerb), 'cars', round(sum(r[4] * r[5] / 100 for r in kerb)))
    print('parked', len(cars))
    # ---------------------------------------------------------------- yards beside sheds: containers, lorries, pipes, coils, pallets, heaps, silos
    yards = []; YK = ['box', 'lorry', 'pipes', 'coils', 'pallets', 'heap', 'silo']; big = []
    for b in B_:
        if b[0] != 5: continue
        r = b[4][0]; o = obb(Polygon([(r[i] / 10, r[i + 1] / 10) for i in range(0, len(r), 2)]))
        if o and o[2] * o[3] > 500: big.append((o[0], o[1], o[2], o[3], o[4]))
    big += [(x, z, w, d, a) for st_, x, z, w, d, a, P in slabs if st_ == 5]
    def fits(x, z, a, l, w):
        c, s = math.cos(a), math.sin(a); P = Polygon([(x + u * l / 2 * c - v * w / 2 * s, z + u * l / 2 * s + v * w / 2 * c) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        if not C.ext.contains(P) or not clear(x, z, max(l, w) / 2) or road_t.hit(P) or solid.hit(P): return False
        n = max(1, round(l / 6))
        for i in range(n): u = -l / 2 + (i + .5) * l / n; X_, Z_ = x + u * c, z + u * s; used[int(X_ // 20), int(Z_ // 20)].append((X_, Z_, 2.5))
        return True
    for x, z, w, d, a in big:
        if d > w: w, d, a = d, w, a + math.pi / 2
        c, s = math.cos(a), math.sin(a)
        for side in (1, -1):
            r = h01(x, z, side)
            if r > .62: continue
            k = 0 if r < .24 else 1 if r < .38 else 2 if r < .44 else 3 if r < .49 else 4 if r < .56 else 5 if r < .59 else 6; L, W, gap = [(12.2, 2.5, 13.4), (13.5, 2.6, 4.2), (9, 5, 11), (8, 4.6, 10), (7, 4, 9), (13, 10, 15), (5, 5, 6.4)][k]
            along = k != 1; ln, wd = (L, W) if along else (W, L); off = d / 2 + wd / 2 + (3.4 if k != 1 else 1.2); u = -w / 2 + ln / 2 + 2 + 9 * h01(z, x); m = 0
            while u < w / 2 - ln / 2 and m < 9:
                X_, Z_ = x + u * c - side * off * s, z + u * s + side * off * c
                if h01(X_, Z_) < .8 and fits(X_, Z_, a, ln, wd):
                    n = 1 + int(3 * h01(Z_, X_)); yards.append(['yard', k, q(X_), q(Z_), round(a + (0 if along else side * math.pi / 2), 2), n]); m += 1
                u += gap
    # ---------------------------------------------------------------- substations: mapped outline and voltage, typical equipment inside
    seen = set(); nsub = 0
    for e in C.load('extra.json'):
        t = e.get('tags', {}); p = C.poly(e) if t.get('power') == 'substation' and not t.get('building') and e.get('geometry') else None
        if p is None or p.area < 700 or e['id'] in seen or not C.ext.contains(p): continue
        seen.add(e['id']); o = obb(p)
        if not o: continue
        x, z, L, W, a = o; nsub += 1
        if W > L: L, W, a = W, L, a + math.pi / 2
        c, s = math.cos(a), math.sin(a); vol = t.get('voltage', '110000'); size = 3 if '500000' in vol else 2 if '220000' in vol else 1
        at = lambda u, v: (x + u * c - v * s, z + u * s + v * c); ok = lambda u, v, r: p.buffer(-1).contains(Point(*at(u, v)).buffer(r)) and not solid.hit(Point(*at(u, v)).buffer(r * .7))
        put = lambda k, u, v, n, da=0: yards.append(['yard', k, q(at(u, v)[0]), q(at(u, v)[1]), round(a + da, 3), n])
        ring = list(p.exterior.coords)
        for (x0, z0), (x1, z1) in zip(ring, ring[1:]):
            l = math.hypot(x1 - x0, z1 - z0); g = 0 if l < 24 else 3; ang = math.atan2(z1 - z0, x1 - x0)          # wall panels, with a gap for the gate in the longest side
            longest = l == max(math.hypot(b[0] - a_[0], b[1] - a_[1]) for a_, b in zip(ring, ring[1:]))
            for t0, t1 in (((0, .5 - 3 / l), (.5 + 3 / l, 1)) if longest and l > 14 else ((0, 1),)): yards.append(['yard', 10, q(x0 + (x1 - x0) * (t0 + t1) / 2), q(z0 + (z1 - z0) * (t0 + t1) / 2), round(ang, 3), round((t1 - t0) * l * 10)])
        gw, pitch = (5 + size * 1.2) * 2 + 1.6, 26 if size > 1 else 40
        v = W / 2 - 13
        rows_ = 0
        while v > (-W / 2 + 22 if W > 46 else 2) and rows_ < 9:
            u = -L / 2 + gw / 2 + 3
            while u < L / 2 - gw / 2:
                if ok(u, v, 5.5): put(8, u, v, size)
                u += gw
            v -= pitch; rows_ += 1
        for i in range(2 if L < 60 else 3 if L < 150 else 5):
            u = (i - (1 if L < 60 else 2 if L < 150 else 4) / 2) * min(20, L / 3.2); v = -W * .08 if W < 46 else -W / 2 + 27
            if ok(u, v, 5): put(7, u, v, 1)
        for u in (0, -L * .25, L * .25):
            if ok(u, -W / 2 + 7, 5): put(9, u, -W / 2 + 7, size); break
    YK += ['transformer', 'gantry', 'control', 'wall', 'fuel']; print('substations', nsub)
    print('yards', len(yards), collections.Counter(YK[y[1]] for y in yards))
    # ---------------------------------------------------------------- filling stations: mapped site, standard building
    nf = 0; vt = STRtree([w['ls'] for w in veh])
    for e in A + POI:
        t = e.get('tags', {})
        if t.get('amenity') != 'fuel': continue
        if e.get('geometry'):
            p = C.poly(e); o = obb(p) if p is not None and C.ext.contains(p) else None
            if not o: continue
            x, z, L, W, a = o; a0 = [a, a + math.pi / 2, a + math.pi, a - math.pi / 2]
        elif 'lon' in e: x, z = (e['lon'] - 119.125) * 89240, -(e['lat'] - 36.7075) * 110977; a0 = [k * math.pi / 8 for k in range(16)]
        else: continue
        if not C.ext.contains(Point(x, z)): continue
        j = int(vt.nearest(Point(x, z))); g = veh[j]['ls']; on = g.interpolate(g.project(Point(x, z))); th = math.atan2(on.y - z, on.x - x)        # the pumps face the nearest road
        a = min(a0, key=lambda v: -math.cos(v + math.pi / 2 - th)); c, s = math.cos(a), math.sin(a); fits_ = None
        for dv in (0, -4, -8, 4, -12, 8, -16, -22):
            for du in (0, 5, -5, 10, -10, 16, -16):
                X_, Z_ = x + du * c - dv * s, z + du * s + dv * c; P = Polygon([(X_ + u * 13.5 * c - v * 11.5 * s, Z_ + u * 13.5 * s + v * 11.5 * c) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
                if C.ext.contains(P) and not road_t.hit(P) and not solid.hit(P): fits_ = (X_, Z_); break
            if fits_: break
        nm = t.get('name', '') + t.get('brand', '') + t.get('operator', '')
        if fits_: yards.append(['yard', 11, q(fits_[0]), q(fits_[1]), round(a, 3), 0 if '石化' in nm else 1 if '石油' in nm or 'Shell' in nm else 2 if '公交' in nm or 'CNG' in nm or '气' in nm else [0, 1, 3][int(h01(x, z) * 3)]]); nf += 1
    print('filling stations', nf)
    # ---------------------------------------------------------------- shops, restaurants, banks and hotels the map knows by name: a board on the nearest wall
    hgt = [b[1] / 10 for b in B_] + [r[6] / 10 for r in I_]
    bt = STRtree(blds); biz, taken = [], collections.defaultdict(list); lost = 0; short = lambda s: re.sub(r'[(（].*?[)）]', '', s).split(';')[0].split('；')[0].strip()
    chain = collections.Counter(short(e.get('tags', {}).get('name:zh') or e.get('tags', {}).get('name') or '') for e in POI)
    CAT = {'restaurant': 0, 'fast_food': 1, 'cafe': 2, 'bank': 3, 'pharmacy': 4, 'hotel': 5, 'cinema': 6, 'post_office': 7, 'clinic': 4, 'bar': 2, 'marketplace': 8, 'food_court': 0, 'hostel': 5, 'fuel': 9, 'library': 8, 'theatre': 6}
    for e in POI:
        t = e.get('tags', {}); nm = t.get('name:zh') or t.get('name') or ''; am = t.get('amenity') or t.get('tourism') or ''
        cat = 8 if t.get('shop') else CAT.get(am, 10 if t.get('office') else None)
        nm = short(nm); ln = sum(1 if ord(ch) > 255 else .58 for ch in nm)
        if cat is None or not nm or ln > 13 or 'lon' not in e: continue
        p = Point((e['lon'] - 119.125) * 89240, -(e['lat'] - 36.7075) * 110977)
        if not C.ext.contains(p): continue
        near = sorted((blds[i].distance(p), int(i)) for i in bt.query(p.buffer(26)) if not blds[i].is_empty)
        if not near: lost += 1; continue
        near = [c for c in near if hgt[c[1]] >= 4.6] or ([] if chain[nm] > 1 or cat in (3, 5, 6) else near)          # a chain is not in a cottage
        if not near: lost += 1; continue
        d0, i = near[0]; G = max(polys(blds[i]), key=lambda g: g.area); ring = list(shapely.geometry.polygon.orient(G, 1.0).exterior.coords); best = None
        for k, ((x0, z0), (x1, z1)) in enumerate(zip(ring, ring[1:])):
            l = math.hypot(x1 - x0, z1 - z0)
            if l < 3.6: continue
            s = LineString([(x0, z0), (x1, z1)]); mid = s.interpolate(min(l - 1.8, max(1.8, s.project(p)))); j = int(vt.nearest(mid)); sc = mid.distance(p) + .6 * min(45, veh[j]['ls'].distance(mid))
            if best is None or sc < best[0]: best = (sc, k, l, x0, z0, (x1 - x0) / l, (z1 - z0) / l, s.project(p))
        if not best: lost += 1; continue
        _, k, l, x0, z0, tx, tz, u = best; w = min(l * .94, max(3, ln * .8 + 1.1)); u = min(l - w / 2, max(w / 2, u)); row = 0; T_ = taken[i, k]
        def free(u, row): return all(r != row or abs(u - v) > (w + o) / 2 + .2 for v, o, r in T_)
        spots = [(u + s * n, r) for r in (0, 1) for n in (0, 3, 6, 9, 12, 18, 24, 32) for s in (1, -1) if w / 2 <= u + s * n <= l - w / 2]
        hit = next((s for s in spots if free(*s)), None)
        if not hit: lost += 1; continue
        u, row = hit; T_.append((u, w, row)); y = min(3.35, hgt[i] - 1.25) + row * 1.25; biz.append(['biz', nm, q(x0 + tx * u), q(z0 + tz * u), round(math.atan2(-tx, tz), 3), q(y), q(w), cat])
    print('business names', len(biz), 'without a building', lost)
    fn = os.path.join(data, 'city-street.json')
    with open(fn, 'w') as f: f.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in [['names'] + names] + out + marks + [['fence', *r] for r in fence] + hedges + gates + yards + biz + tact + kerb + cars) + '\n]\n')
    print('wrote', fn, os.path.getsize(fn) // 1024, 'KB', collections.Counter(KINDS[o[0]] for o in out))


if __name__ == '__main__': main(sys.argv[1], sys.argv[2])
