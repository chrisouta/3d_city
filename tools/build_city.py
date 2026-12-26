#!/usr/bin/env python3
"""Turn raw OpenStreetMap extracts into the compact files the 3D page loads.

usage: build_city.py RAW_DIR OUT_DIR
World units are metres. +x is east, +z is south, y is up.
Everything that is not in OpenStreetMap (infill housing, trees, farm sheds) is
generated from a fixed seed and flagged so the page can tell the two apart.
"""
import json, math, os, sys, random, heapq, collections
import numpy as np
import shapely, shapely.ops
from shapely.geometry import Polygon, LineString, Point, box, MultiPolygon, MultiLineString
from shapely.ops import unary_union, polygonize, linemerge
from shapely.strtree import STRtree
from shapely.prepared import prep
from shapely import affinity
import mapbox_earcut as earcut
import atlas, crossings

TILE = 1000

ROAD_W = {  # class: (one-way width, two-way width, sidewalk)
 'motorway': (12.5, 25, 0), 'trunk': (13, 24, 4), 'primary': (12.5, 22, 5), 'secondary': (10.5, 17, 4.5),
 'tertiary': (8, 13, 3.5), 'motorway_link': (7.5, 9, 0), 'trunk_link': (7, 9, 1), 'primary_link': (7, 9, 1.5),
 'secondary_link': (6.5, 8, 1.5), 'tertiary_link': (6, 8, 1.5), 'residential': (6, 7, 1.5), 'unclassified': (6.5, 8, 1.5),
 'living_street': (5, 6, 1), 'service': (4.5, 5, 0), 'construction': (8, 10, 0), 'track': (3.5, 3.5, 0)}
PATHS = {'pedestrian': 6, 'footway': 2.4, 'path': 2, 'cycleway': 2.6, 'steps': 3}
MAJOR = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'}

# ground kinds, shared with js/ground.js
K = dict(farm=0, urban=1, grass=2, walk=3, asphalt=4, plaza=5, earth=6, pitch=7, track=8, ballast=9, parking=10,
         industrial=11, courtyard=12, court=13, runway=14, salt=15, village=16, median=17)

# heights in metres: (height, source) source d = documented, e = estimated from photos / type
NAMED = {
 '潍坊国际金融大厦': (144, 'd'), '万达中心A座': (100, 'd'), '万达中心B座': (100, 'd'), '潍坊富力铂尔曼酒店': (77, 'd'),
 '万达广场(潍坊店)': (24, 'e'), '泰华大厦': (92, 'e'), '世纪泰华广场': (26, 'e'), '泰华城·假日广场': (27, 'e'), '泰华城新天地': (24, 'e'),
 '六合广场': (22, 'e'), '泰华城停车楼': (20, 'e'), '潍坊百货大楼': (26, 'e'), '中百大厦': (30, 'e'), '中胜大厦': (68, 'e'),
 '东方大酒店': (18, 'e'), '潍坊金融大厦': (62, 'e'), '银座商城(潍坊店)': (26, 'e'), '佳乐家(新华店)': (24, 'e'), '佳乐家新华店三期': (26, 'e'),
 '潍坊市公安局北楼': (72, 'd'), '潍坊市公安局南楼': (44, 'd'), '潍坊市政务服务中心': (22, 'e'), '阳光大厦': (88, 'e'), '投资大厦': (78, 'e'),
 '天马国际商务大厦': (84, 'e'), '辰隆·理想国际商务大厦': (72, 'e'), '华润国际商务大厦': (24, 'e'), '创业中心大厦': (92, 'e'),
 '金诺大厦': (58, 'e'), '新建业大厦': (66, 'e'), '亨德大厦': (60, 'e'), '泰康大厦': (56, 'e'), '宝鼎国际': (78, 'e'), '中城国际大厦': (74, 'e'),
 '世界之窗商务大厦': (70, 'e'), '晟景商务大厦': (62, 'e'), '创富商务大厦': (66, 'e'), '潍坊电力大厦': (58, 'e'), '潍坊邮电大厦': (72, 'e'),
 '泰恒大厦': (52, 'e'), '亚星大厦': (64, 'e'), '吉祥大厦': (54, 'e'), '东盛大厦': (56, 'e'), '齐润大厦': (58, 'e'), '天翔大厦': (54, 'e'),
 '沈潍大厦': (62, 'e'), '联运大厦': (50, 'e'), '化建大厦': (54, 'e'), '金利大厦': (48, 'e'), '中国人寿大厦': (64, 'e'), '金宇国际商务广场': (88, 'e'),
 '泰华·领域': (92, 'e'), '摩尔公寓': (108, 'e'), '谷德广场': (24, 'e'), '吾悦广场(潍坊店)': (26, 'e'), '新辰天地购物中心': (24, 'e'), '大润发(奎文店)': (18, 'e'),
 '潍坊商品城南区': (14, 'e'), '潍坊商品城北区': (14, 'e'), '鲁伟商务中心': (60, 'e'), '圣邦东领道': (64, 'e'), '潍坊学院图书馆': (28, 'e'),
 '广电数码广场': (22, 'e'), '水上皇宫酒店': (22, 'e'), '庆鹏国际': (60, 'e'), '潍坊市体育馆': (24, 'e'), '体育馆': (20, 'e'),
 '潍坊东站站房': (24, 'e'), '泰华城(坊子店)': (22, 'e')}
for c in 'CDEF': NAMED['泰华城水印公寓%s座' % c] = (84, 'e')
HISTORIC = ('关帝庙', '文昌阁', '戏台', '城隍庙', '万印楼', '郑板桥', '齐民要术馆', '旧址', '故居', '五道庙', '古玩城入口', '红木城入口', '玉清宫',
            '集文斋', '美术馆', '小洋楼', '全国书画名家展示馆', '杨家埠风筝博物馆', '潍坊文化产权交易中心')
# OSM ids modelled by hand in js/landmarks.js, or not really buildings
# buildings drawn by hand that the map does not have: x, z, width, depth, angle
DRAWN = [(991, -480, 108, 32, 0.019), (978, -518.5, 36, 2, 0), (4210.5, 40, 80, 38, -0.04), (4210.5, 63, 38, 10, -0.04), (4212, 87, 24, 6, 0), (-2259.5, -1182, 52, 18, 0.1), (-2230, -1222, 84, 52, 0), (3966, 452, 44, 24, 0), (3981, 465, 13, 22, 0), (3983, 433, 12, 3, 0), (3264, -1484, 39, 18, 0), (3262, -1455, 48, 6, 0), (2403.5, -1466, 46, 22, -0.05), (2403, -1452, 24, 10, 0), (2427, -1419.5, 30, 4, -0.05), (8302, -704, 12, 9, 0), (8272, -783, 80, 4, 0), (7029, 2861, 8, 50, 0), (1403, 2686, 28, 28, 0), (6500, 2964, 42, 8, 0), (1037, 1417, 22, 7, 0.1), (-2852, -568, 22, 11, 0.12), (7303, -690, 26, 15, 0.01), (7303, -706, 28, 5, 0), (-257, -1368, 13, 46, -0.04), (515, -619, 32, 8, 0), (514, -597, 16, 10, 0), (-51, -1819, 25, 15, -0.07),
         (617, -137, 58, 78, -.055), (551, -112, 66, 20, -.115), (588, -50.5, 12, 7, -.1), (606, -64, 26, 12, -.1), (864.5, -1430, 20, 106, 0), (840, -1357, 72, 20, .08), (-1764, -592, 60, 66, 0), (-1588, -374, 72, 52, 0), (-1681, -371, 61, 28, 0), (-1695, -274, 34, 32, 0), (-1696, -223, 34, 32, 0), (-1872, -762, 27, 27, -.35), (2289, 5674, 112, 24, 0), (2315, 5707, 62, 32, 0), (2258, 5711, 60, 56, 0), (4347.5, 4234.5, 99, 133, 0), (4348.5, 4364.5, 70, 22, 0), (4346.5, 4400, 82, 23, 0), (4430, 4227, 30, 32, 0), (4432, 4279.5, 32, 30, 0), (4489, 4269, 7, 46, 0), (4152, 4342, 30, 26, 0),      # Transport College: js/colleges.js
         (5229.5, -1758, 95, 24, 0), (5189, -1585.5, 12, 22, 0), (5183, -1686, 12, 22, 0),      # Hongde campus
         (852, -741, 44, 30, 0), (937.5, -680, 50, 24, 0), (1003, -690, 34, 40, .1), (1023, -848, 52, 22, 0), (973, -627, 18, 16, 0), (983, -776, 12, 12, 0),      # Vocational College and the newspaper
         (2106, -463, 42, 32, -.4), (2090, -506, 30, 12, 0), (2110, -335, 40, 18, 0), (2064, -335.5, 44, 16, 0),      # College of Information Technology
         (-2464, -1088, 32, 25, 0), (-2536, -1088, 30, 26, 0), (-2527, -1074.5, 18, 9, 0), (-1036, 162, 20, 11, 0), (-1066, 284, 10, 10, 0), (-968, 258, 7, 7, .4),      # north wall, Dongyuan Park
         (-2791.7, 971.2, 172, 38, .435), (-2759.5, 901.8, 180, 116, .435), (-2828, 1001, 15, 5, -.47), (-2798.4, 1014.8, 15, 5, 1.34), (-2800.6, 1063.9, 34, 10, .495), (-2820, 1071, 4, 4, 0), (-2035, -26, 28, 27, .903), (-2566, -242, 32, 14, .01), (-2283, -336, 22, 36, .03), (-2279.5, -357.5, 18, 8, .5), (-2243, -262, 16, 7, .04), (-2412, -413.5, 13, 20, .06), (-2216.5, -314.5, 12, 6, 0),
         (163.5, 55.7, 56, 17, .04), (164, 121.5, 42, 9, .03), (101.5, 190, 32, 9, 0), (165, 194, 94, 24, .05), (378, 4497.5, 62, 16, -.02), (379, 4530.5, 48, 5, -.02), (4854, -1479, 14, 5, 1.6),      # js/town.js
         (104.3, 633.2, 34.5, 7, .264), (109.6, 621.7, 38, 7.6, .433), (103.6, 644.6, 42, 12.4, .22), (133.5, 640.5, 8, 8, 0), (173.5, 659.3, 20, 20, 0), (191.5, 653, 2, 8.4, -.35), (148, 627, 3, 2, 0),      # Ledaoyuan: js/camp.js
         (3304, 751, 44, 10, -.26), (3307.5, 765, 28, 28, -.26), (3298, 730, 13, 46, -.26), (3168, 471, 66, 28, .04), (3167, 543.5, 64, 26, 0), (3167, 624, 64, 26, 0), (3795, -657, 52, 30, 0), (3853, -621.5, 20, 4, 0),      # animal science college and the towers behind it, Beihai School: js/spots.js
         (5418, -1140, 14, 10, 0), (5423, -1133, 8, 5, 0), (5439, -1134, 13, 3, 0), (5431, -1134, 16, 20, 0), (5370, -1165, 40, 23, 0), (-2105.5, 1015.5, 19, 9, 1.27), (-1731.5, 918.2, 6, 6, .75),      # Zhiyuan school, waterfall in the People's Park
         (-2190.5, 410, 54, 53.5, .04), (-2100, 300.5, 25, 44, .29), (-2068, 300, 32, 46, .19), (-2080, 281, 20, 11, .19), (1351, 2282, 41, 44, 0),      # domed corner house, cultural palace, Ledao church: js/center.js
         (-677, -1447.5, 84, 12.6, 0), (-715, -1452.2, 12.4, 35.8, 0), (-628.3, -1452.2, 11.6, 32.6, 0), (-668.5, -1439.5, 11.8, 5, 0), (-672.7, -1508.2, 82, 33, 0), (-637.4, -1377.6, 29.4, 12.6, -.02), (-654.4, -1330.4, 38.8, 8, .05), (-701.8, -1360, 24.4, 6.6, -.05), (-690, -1344.6, 22, 6, -.02),
         (-747.6, -1369.7, 35.8, 10.6, -.01), (-727, -1346, 46, 10, -.02), (-592, -1429.5, 31.5, 10.6, 0), (-592, -1411.5, 31.5, 12.8, 0), (-592, -1395.6, 31.5, 10.6, 0), (-618, -1498, 10.4, 12.6, 0), (-609.5, -1505, 4, 4, 0), (-603.5, -1497, 4, 4, 0), (-740, -1399, 34, 19, 0), (-814, -1399, 1, 9, 0),      # Xinhua Printing Factory
         (161.5, 5306.5, 20, 13, -1.19), (193, 5306, 21, 14, -1.55), (165.3, 5190, 24, 10, -.072), (235.5, 5297, 55, 17.5, .055), (169.5, 5123.3, 95.5, 43, 0), (4417, -697, 24, 3, 0), (4416, -722, 24, 14, 0), (4416.5, -745, 2, 2, 0), (4110, -735, 19, 19, 0), (4405, -1463.5, 21, 2, 0), (4488, -1140, 62, 14, 0),
         (-2662, 1124, 46, 62, .486), (-2044, 459, 58, 25, .288), (-2087, 446, 34, 18, .288),
         (-1665.8, 865.0, 68, 7, -0.44), (-1594.4, 818.5, 44, 5, -0.913), (-1615.5, 768.1, 30, 16, -0.913), (-1559.9, 701.1, 34, 15, -0.913), (-1536.9, 713.8, 8, 8, 0), (-1528.1, 687.7, 14, 8, -0.613), (-1511, 455, 6, 6, 0),
         (-122, -655, 19, 17, -.08), (-111, -616, 5, 3, 0), (-137.6, -742, 45, 28, -.088), (-165.5, -652.5, 7, 8, 0), (-86, -762, 7, 8, 0), (-164.5, -632, 30, 10, -.055), (-156, -607, 19, 9, -.5), (-181, -762, 13, 24, -.08), (-86, -600.5, 13, 3, -.08),
         (-1531.8, -1267.2, 39, 5, -1.214), (-1518, -1283, 16, 5, .343), (-1525.6, -1286.3, 8, 8, .35), (-1667, -1302, 26, 36, 0), (-1670, -1273, 9, 9, 0)]      # old town;      # river garden;      # coach station with the shadow traced beside it, maternity hospital
SKIP = {1237990865, 479410784, 902359565, 523739854, 801946126, 1084486176, 1411592765, 1084486170, 1084486171, 1084486172, 486388578, 1246932356, 942261422, 942261423, 1246932358, 1064554563, 1064554564, 1281764425, 1211569187, 1211569188, 1211569197, 1211569198, 1211618094, 1033316222, 1299544866, 702095064, 1120342366, 21533264, 1312255524, 988206468, 11884862, 707238607, 11789163, 11822161, 11953534, 11789162, 13407471, 708450124, 11955133, 11884861, 11884860, 11786768, 707238608, 788341802, 790746055,      # Weifang University, from photographs
        998772727, 998772731, 807295589, 803044635, 342316535, 554924841, 1237990856, 801946120, 801946121, 801946122, 801946123, 1381196605, 1381196606, 1381196607, 1381196608, 19037397, 1192128814, 1192128815, 1084486169,      # both banks at Taihua, from photographs
        427163017, 442375042, 1084486159, 1084486161, 1084486163, 1084486196, 807295590, 708406915, 799128231, 708721783, 890512276,
        799128196, 925019742, 799128212, 925019749, 925019756, 925019757, 799128211, 985034338, 985034339, 445662436,
        1121252852, 1237990859, 1237990860, 1237990861, 1115422419, 442375057, 801946107, 801672621, 925019743, 469020359, 869127112, 869127113, 983653457, 1125396327,
        # second set, js/landmarks2.js
        107007992, 488678163, 988206462, 988206464, 988206466, 988206467, 988206494, 988206495, 988206469, 988206471, 988206472, 988206473, 988206474,
        988206475, 988206476, 988206477, 988206478, 988206479, 988206480, 988206484, 988206485, 988206486, 497705233, 925801493, 423733252, 1029495702,
        1378927580, 1246342453, 1246342455,
        # third set, js/landmarks3.js
        1069662769, 1069662770, 1381196631, 820001396, 820001397}
# per-building overrides: id -> (style, height, source). Wanda heights are from The Skyscraper Center.
BY_ID = {804341755: ('tower', 88, 'e'), 804341756: ('tower', 88, 'e'), 804341757: ('office', 22, 'e'), 1133808660: ('tower', 78, 'e'), 1381196639: ('historic', 8.5, 'e'), 1381196640: ('historic', 8.5, 'e'), 7102827: ('glass', 23.1, 'd'), 497570673: ('plain', 8, 'e'), 1381196607: ('glass', 122, 'e'), 1381196608: ('glass', 116, 'e'), 1381196605: ('tower', 96, 'e'), 1381196606: ('tower', 96, 'e'),
         1133808651: ('tower', 113, 'd'), 1133808653: ('tower', 113, 'd'), 1133808656: ('tower', 109, 'd'), 1133808652: ('retail', 12, 'e'), 1133808654: ('tower', 113, 'd'),
         1133808655: ('tower', 113, 'd'), 1133808648: ('retail', 10, 'e'), 1133808649: ('retail', 10, 'e'), 1133808657: ('retail', 10, 'e'), 801946106: ('retail', 22, 'e'),
         1084486162: ('historic', 4.6, 'e'), 925019754: ('plain', 7, 'e'), 925019747: ('plain', 7, 'e'), 878201592: ('retail', 13, 'e'), 1121252853: ('retail', 14, 'e'), 1121252854: ('office', 34, 'e')}


class City:
    def __init__(s, raw, bbox, origin, seed, city):
        s.raw, s.bbox, s.city = raw, bbox, city
        s.la0, s.lo0 = origin
        s.kx = 111319.5 * math.cos(math.radians(s.la0)); s.kz = 110977.0
        s.rng = random.Random(seed)
        a, b, c, d = bbox
        x0, z1 = s.pt(a, b); x1, z0 = s.pt(c, d)
        s.ext = box(x0, z0, x1, z1); s.x0, s.z0, s.x1, s.z1 = x0, z0, x1, z1

    def pt(s, lat, lon): return ((lon - s.lo0) * s.kx, -(lat - s.la0) * s.kz)
    def line(s, g): return [s.pt(p['lat'], p['lon']) for p in g if p]

    def load(s, f):
        p = os.path.join(s.raw, f)
        if not os.path.exists(p): return []
        E = json.load(open(p))['elements']
        if not os.environ.get('TRY'): return E
        a, b, c, d = s.bbox; ok = lambda g: any(q_ and a - .004 < q_['lat'] < c + .004 and b - .005 < q_['lon'] < d + .005 for q_ in g)      # TRY=lat0,lon0,lat1,lon1 builds a small window for a quick look
        return [e for e in E if ok([e] if 'lat' in e else e.get('geometry') or [q_ for m in e.get('members', []) for q_ in m.get('geometry') or []])]

    def poly(s, e):
        """Polygon for a closed way or a multipolygon relation, else None."""
        try:
            if e['type'] == 'way':
                p = s.line(e['geometry'])
                if len(p) < 4 or p[0] != p[-1]: return None
                g = Polygon(p)
            else:
                rings = {'outer': [], 'inner': []}
                for m in e.get('members', []):
                    if m.get('geometry') and m['type'] == 'way':
                        l = s.line(m['geometry'])
                        if len(l) > 1: rings['inner' if m.get('role') == 'inner' else 'outer'].append(LineString(l))
                out = unary_union([make(p) for p in polygonize(unary_union(rings['outer']))]) if rings['outer'] else None
                if out is None or out.is_empty: return None
                inn = [make(p) for p in polygonize(unary_union(rings['inner']))] if rings['inner'] else []
                g = out.difference(unary_union(inn)) if inn else out
            g = make(g)
            return None if g.is_empty else g
        except Exception as ex:
            print('  bad polygon', e['id'], ex); return None


def make(g):
    if not g.is_valid: g = g.buffer(0)
    return g

def polys(g):
    if g is None or g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    if hasattr(g, 'geoms'): return [p for q in g.geoms for p in polys(q)]
    return []

def lines(g):
    if g is None or g.is_empty: return []
    if g.geom_type in ('LineString', 'LinearRing'): return [g]
    if hasattr(g, 'geoms'): return [p for q in g.geoms for p in lines(q)]
    return []

def h01(*a):
    """stable hash to 0..1"""
    v = 2166136261
    for x in a:
        for ch in str(x).encode(): v = ((v ^ ch) * 16777619) & 0xffffffff
    v ^= v >> 15; v = (v * 2246822519) & 0xffffffff; v ^= v >> 13
    return v / 4294967296

def tri(p):
    """earcut one polygon -> flat int decimetre coords, indices"""
    rings = [list(p.exterior.coords)[:-1]] + [list(r.coords)[:-1] for r in p.interiors]
    rings = [r for r in rings if len(r) > 2]
    v = np.array([c for r in rings for c in r], dtype=np.float64)[:, :2]
    ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
    return v, earcut.triangulate_float64(v, ends)

def q(v): return int(round(v * 10))

def obb(p):
    """(cx, cz, long, short, angle) with angle folded to -45..45 degrees for the axis nearest east-west"""
    r = list(p.minimum_rotated_rectangle.exterior.coords)
    if len(r) < 5: return None
    a, b, c = r[0], r[1], r[2]
    l1, l2 = math.dist(a, b), math.dist(b, c)
    ang = math.atan2(b[1] - a[1], b[0] - a[0]); w, d = l1, l2
    while ang > math.pi / 4: ang -= math.pi / 2; w, d = d, w
    while ang <= -math.pi / 4: ang += math.pi / 2; w, d = d, w
    ce = p.minimum_rotated_rectangle.centroid
    return ce.x, ce.y, w, d, ang

def rect(cx, cz, w, d, ang):
    c, s = math.cos(ang), math.sin(ang)
    return Polygon([(cx + x * c - z * s, cz + x * s + z * c) for x, z in ((-w/2, -d/2), (w/2, -d/2), (w/2, d/2), (-w/2, d/2))])


def build(raw, bbox, origin, out, seed, city):
    C = City(raw, bbox, origin, seed, city); rng = C.rng
    R, A, B, X = C.load('roads.json'), C.load('areas.json'), C.load('buildings.json'), C.load('extra.json')
    print('raw', len(R), len(A), len(B), len(X))

    # ---------------------------------------------------------------- areas
    area = collections.defaultdict(list)
    wlines = []
    for e in A + X:
        t = e['tags']
        if e['type'] == 'node': continue
        if t.get('waterway') in ('river', 'stream', 'canal', 'drain', 'ditch') and t.get('tunnel') is None and e['type'] == 'way':
            l = C.line(e['geometry'])
            if len(l) > 1: wlines.append((LineString(l), {'river': 9, 'canal': 7, 'stream': 3.5}.get(t['waterway'], 2)))
            continue
        p = C.poly(e)
        if p is None: continue
        p = p.intersection(C.ext)
        if p.is_empty: continue
        lu, le, na, am = t.get('landuse'), t.get('leisure'), t.get('natural'), t.get('amenity')
        nm = t.get('name', '')
        rec = (p, nm, t, e['id'])
        if am == 'fuel': area['industrial'].append((p.buffer(3), '', t, e['id']))          # paved forecourt, pumps come from build_street.py
        elif e['id'] in (763375589, 552864093, 416438446, 1381196632): area['themepark'].append(rec)          # tobacco works arts park; amusement park tagged as a playground
        elif na == 'water' or lu in ('reservoir', 'basin'): area['water'].append(rec)
        elif lu == 'salt_pond': area['salt'].append(rec)
        elif lu == 'residential': area['residential'].append(rec)
        elif lu in ('industrial', 'garages'): area['industrial'].append(rec)
        elif lu == 'commercial': area['commercial'].append(rec)
        elif lu == 'retail' or am == 'marketplace': area['retail'].append(rec)
        elif lu == 'construction': area['construction'].append(rec)
        elif lu == 'military' or t.get('aeroway') == 'aerodrome': area['closed'].append(rec)
        elif lu == 'railway': area['railway'].append(rec)
        elif lu in ('forest',) or na in ('wood',): area['wood'].append(rec)
        elif le in ('park', 'garden') or lu in ('grass', 'cemetery', 'flowerbed', 'religious') or na == 'scrub': area['park'].append(rec)
        elif le == 'pitch' or le == 'schoolyard': area['pitch'].append(rec)
        elif le == 'track': area['track'].append(rec)
        elif am == 'parking' and t.get('parking') == 'underground': pass
        elif am == 'parking' or t.get('amenity') == 'parking_space': area['parking'].append(rec)
        elif am in ('school', 'kindergarten', 'college', 'university'): area['school'].append(rec)
        elif am in ('hospital',): area['hospital'].append(rec)
        elif t.get('place') == 'square' or t.get('highway') == 'pedestrian': area['plaza'].append(rec)
        elif t.get('aeroway') in ('apron',): area['apron'].append(rec)
        elif t.get('tourism') == 'theme_park': area['themepark'].append(rec)
    for e in R:   # pedestrian areas
        t = e['tags']
        if t.get('area') == 'yes' or (t.get('highway') == 'pedestrian' and e['geometry'][0] == e['geometry'][-1] and len(e['geometry']) > 5):
            p = C.poly(e)
            if p is not None and p.area > 60: area['plaza'].append((p.intersection(C.ext), t.get('name', ''), t, e['id']))
    if city:                       # substations: paved yards, equipment comes from build_street.py
        for e in C.load('extra.json'):
            t = e.get('tags', {}); p = C.poly(e) if t.get('power') == 'substation' and not t.get('building') and e.get('geometry') else None
            if p is not None and p.area > 700 and C.ext.contains(p): area['industrial'].append((p, '', t, e['id']))
        for e in C.load('pois.json') + (C.load('overture.json') if os.path.exists(os.path.join(raw, 'overture.json')) else []):
            if e.get('tags', {}).get('amenity') == 'fuel' and 'lon' in e:
                p = Point((e['lon'] - 119.125) * 89240, -(e['lat'] - 36.7075) * 110977).buffer(24)
                if C.ext.contains(p): area['industrial'].append((p, '', e['tags'], e['id']))
    clear = Polygon()
    if city:      # forecourts of the hand-built landmarks: paved, and free of guessed trees
        fc = lambda *r: rect(*r)
        court = [fc(-1027.5, 7371.5, 96, 58, 1.296), fc(-4157.4, -1486, 16, 26, .055), fc(-2325, -835.5, 26, 22, .02), fc(-5300, -2676, 25, 52, .02), fc(4738, -1385, 40, 70, .05),
                 fc(7224.5, -1631, 128, 118, 0), fc(7224, -1497, 60, 26, 0), fc(-2620.4, -742, 28, 12, .04), fc(-711, 5350, 40, 24, -.27)]
        for q0 in court: area['plaza'].append((q0, '', {}, 0))
        clear = make(unary_union([q0.buffer(5) for q0 in court] + [fc(-2700, -481, 20, 36, 0), fc(-2045, -66, 26, 60, 0), fc(180, 5325, 60, 22, 0), fc(7224.5, -1624, 226, 232, 0), fc(-2619.5, -791, 30, 118, .04), fc(-739.6, 5250, 88, 196, -.27), fc(-828, 5232, 40, 40, -.27), fc(-687, 5210, 34, 24, -.27), Point(-2308, 3290).buffer(39),
                 fc(-2034.7, 724, 54, 66, .353), fc(-2063, 710, 12, 100, .353), fc(-2021, 682, 26, 18, .353), fc(-2001.7, 725.4, 20, 34, .353), fc(-2026.3, 767.5, 22, 20, .353), fc(-2064, 780, 22, 28, .353), box(11900, 4200, 12047, 4960), fc(-2447, -738.9, 112, 10, .038), box(-2822, 1050, -2784, 1074)] + [Point(x, z).buffer(13) for x, z in ((174, 660), (4211, 4219), (-1909, -2560), (-174, -1903), (7103, -48), (2490, 6186), (7216, -7521), (7101, -7519))]))
    if city:      # amusement park, laid out after photographs from its big wheel: the lake round the castle, brick squares and walks
        lake = Polygon([(2604, -797), (2611, -811), (2628, -818), (2644, -811), (2650, -800), (2646, -786), (2660, -769), (2672, -748), (2667, -731), (2653, -720), (2634, -713), (2612, -716), (2601, -728), (2599, -745), (2603, -764), (2598, -781)]).buffer(-4).buffer(7, quad_segs=6).buffer(-3); isle = Point(2625, -764).buffer(16, quad_segs=6).union(LineString([(2618, -764), (2602, -766)]).buffer(7)).buffer(2).buffer(-2)
        area['water'].append((lake.difference(isle), '', {}, 0)); ride = [LineString([(2472, -822), (2606, -833)]).buffer(17), box(2558, -792, 2592, -756), Point(2673, -822).buffer(23), Point(2688, -877).buffer(12), Point(2760, -712).buffer(18), Point(2674, -714).buffer(10), Point(2702, -735).buffer(8), Point(2688, -766).buffer(10), Point(2641, -692).buffer(9), Point(2720, -716).buffer(9)]
        clear = make(unary_union([clear, *ride])); walk = [Polygon([(2540, -812), (2590, -812), (2600, -800), (2597, -789), (2560, -795), (2530, -789)]), LineString([(2742, -793), (2716, -766), (2692, -742), (2682, -716), (2662, -698), (2640, -690), (2600, -690)]).buffer(6), LineString([(2594, -798), (2609, -796)]).buffer(4), LineString([(2657, -801), (2690, -790), (2716, -766)]).buffer(4), Point(2674, -714).buffer(13)]
        area['plaza'].append((make(unary_union(walk).difference(lake.buffer(1.5))), '', {}, 0))
    print({k: len(v) for k, v in area.items()})

    def U(k): return make(unary_union([r[0] for r in area[k]])) if area[k] else Polygon()
    wpoly = U('water')
    fw_ = os.path.join(os.path.dirname(raw.rstrip('/')), 'atlas', 'water.json')      # shorelines from the satellite where the map has only the line of a river
    if city and os.path.exists(fw_):
        seen_ = make(unary_union([make(Polygon([(r_[0][i] / 10, r_[0][i + 1] / 10) for i in range(0, len(r_[0]), 2)], [[(h[i] / 10, h[i + 1] / 10) for i in range(0, len(h), 2)] for h in r_[1:]])) for r_ in json.load(open(fw_))])).intersection(C.ext).difference(wpoly.buffer(12))
        seen_ = make(unary_union([seen_, Polygon([(9050, -1722), (9000, -1722), (8955, -1722), (8922, -1708), (8903, -1680), (8890, -1655), (8872, -1640), (8880, -1615), (8900, -1640), (8922, -1655), (8940, -1680), (8965, -1688), (9005, -1690), (9050, -1692)]).buffer(2)]))      # side channel under the red bridge
        seen_ = make(seen_.buffer(-3).buffer(3)); seen_ = [p for p in polys(seen_) if p.area > 500]; print('water seen from space', len(seen_), round(sum(p.area for p in seen_) / 1e6, 2), 'km2'); wpoly = make(unary_union([wpoly] + seen_))
    wl = [l.buffer(w, cap_style=2) for l, w in wlines]
    # keep line-buffer water only where no polygon already covers the river
    water = make(unary_union([wpoly] + [b.difference(wpoly.buffer(25)) for b in wl])).intersection(C.ext)
    water = make(water.buffer(1.0).buffer(-1.0).simplify(0.6))
    water = unary_union([p for p in polys(water) if p.area > 60])
    water_near = water.buffer(3)
    pw = prep(water_near)

    # ---------------------------------------------------------------- roads
    ways = []
    for e in R:
        t = e['tags']; h = t.get('highway')
        l = C.line(e['geometry'])
        if len(l) < 2 or t.get('area') == 'yes': continue
        if h in ('proposed', 'elevator', 'rest_area', 'services', None): continue
        if t.get('tunnel') and h not in ('trunk', 'primary', 'secondary'): continue
        ways.append(dict(id=e['id'], h=h, l=l, t=t, one=t.get('oneway') in ('yes', '1', 'true') or h in ('motorway',),
                         br=t.get('bridge') not in (None, 'no'), tun=bool(t.get('tunnel')), layer=int(t.get('layer', '0').split(';')[0] or 0)))
    rails = [dict(l=C.line(e['geometry']), t=e['tags'], br=e['tags'].get('bridge') not in (None, 'no')) for e in R if e['tags'].get('railway') in ('rail', 'disused') and len(e['geometry']) > 1]
    for w in ways:
        cl = ROAD_W.get(w['h'])
        if cl:
            wd = cl[0] if w['one'] else cl[1]
            try: n = int(w['t'].get('lanes', '0'))
            except ValueError: n = 0
            if n and w['h'] in MAJOR: wd = max(6.5, n * 3.5 + 1.5)
            if w['h'] == 'motorway' and w['t'].get('ref') == 'G20': wd = 16.8      # widened to eight lanes: photographs of October 2021
            w['w'] = wd; w['sw'] = cl[2]
        else: w['w'] = PATHS.get(w['h'], 3); w['sw'] = 0

    # bridges: flat river crossing, or raised over a road / railway?
    veh = [w for w in ways if w['h'] in ROAD_W]
    major_ls = [(w, LineString(w['l'])) for w in veh if w['h'] in MAJOR or w['h'] in ('residential', 'unclassified')]
    rail_ls = [LineString(r['l']) for r in rails]
    under_tree = STRtree([l for _, l in major_ls]); rail_tree = STRtree(rail_ls) if rail_ls else None
    H = {}
    def key(p): return (round(p[0], 1), round(p[1], 1))
    for w in veh:
        if not w['br'] or w['tun']: continue
        ls = LineString(w['l']); lay = max(1, w['layer'])
        over = rail_tree is not None and any(rail_ls[i].crosses(ls) for i in rail_tree.query(ls))
        if not over:
            for i in under_tree.query(ls):
                o, ol = major_ls[i]
                if o is not w and o['layer'] < lay and not o['br'] and ol.crosses(ls): over = True; break
        if not over and lay < 2 and (pw.intersects(ls)): w['river'] = True; continue
        if not over and lay < 2: w['river'] = pw.intersects(ls); 
        if over or lay >= 2 or w['h'] in ('motorway', 'trunk', 'trunk_link', 'motorway_link'):
            w['river'] = False
            z = 7.0 * min(lay, 2)
            for p in w['l']: H[key(p)] = max(H.get(key(p), 0), z)
    foot_br = crossings.footbridges(R, C.line) if city else []; print('footbridges over streets', len(foot_br))
    # ramps: spread height along connected roads at 4 percent
    adj = collections.defaultdict(list)
    for w in veh:
        if w['tun'] or w['h'] in ('service', 'track', 'residential', 'living_street'): continue
        for a, b in zip(w['l'], w['l'][1:]):
            d = math.dist(a, b); ka, kb = key(a), key(b); adj[ka].append((kb, d)); adj[kb].append((ka, d))
    slope = 0.042
    pqh = [(-h, k) for k, h in H.items()]; heapq.heapify(pqh)
    while pqh:
        h, k = heapq.heappop(pqh); h = -h
        if h < H.get(k, 0) - 1e-6: continue
        for k2, d in adj[k]:
            n = h - d * slope
            if n > 0.05 and n > H.get(k2, 0) + 1e-6: H[k2] = n; heapq.heappush(pqh, (-n, k2))
    def densify(l, step=12):
        o = []
        for a, b in zip(l, l[1:]):
            n = max(1, int(math.dist(a, b) / step)); ha, hb = H.get(key(a), 0), H.get(key(b), 0)
            for i in range(n):
                f = i / n; hh = ha + (hb - ha) * f
                if ha == 0 or hb == 0:   # ramp foot inside a long segment
                    d = math.dist(a, b); hh = max(0, ha - d * f * slope, hb - d * (1 - f) * slope)
                o.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, hh))
        o.append((l[-1][0], l[-1][1], H.get(key(l[-1]), 0))); return o
    cs_fill, cs_park, mrails, greenness = Polygon(), Polygon(), [], None
    if city:                       # avenues: one sheet of asphalt with a rail down the middle, or a planted strip where the photographs show green
        import carriage; greenness = atlas.Grid(os.path.dirname(raw.rstrip('/')), 'green'); f_, p_, mrails = carriage.apply(veh, greenness, lambda w: not any(H.get(key(p), 0) > 0 for p in w['l']))
        cs_fill = make(unary_union(f_)); cs_park = make(unary_union(p_))
    raised, flat = [], []
    for w in ways:
        if w['tun']: continue
        if w in veh and any(H.get(key(p), 0) > 0 for p in w['l']):
            d = densify(w['l']); run = [d[0]]; up = d[0][2] > 0.35 or d[1][2] > 0.35
            for p, n in zip(d, d[1:]):
                nup = max(p[2], n[2]) > 0.35
                if nup != up:
                    (raised if up else flat).append((w, run)); run = [p]; up = nup
                run.append(n)
            (raised if up else flat).append((w, run))
        else: flat.append((w, [(p[0], p[1], 0) for p in w.get('l2', w['l'])]))
    print('raised pieces', len(raised), 'flat', len(flat))

    def buf(it, extra=0): return [LineString([(p[0], p[1]) for p in l]).buffer(w['w'] / 2 + extra, cap_style=1 if extra == 0 else 2, join_style=1, quad_segs=3) for w, l in it if len(l) > 1]
    fv = [x for x in flat if x[0]['h'] in ROAD_W]
    maj = [x for x in fv if x[0]['h'] in MAJOR]; mino = [x for x in fv if x[0]['h'] not in MAJOR]
    asphalt = make(unary_union(buf(fv) + [cs_fill])); major_u = make(unary_union(buf(maj) + [cs_fill]))
    walks = make(unary_union([LineString([(p[0], p[1]) for p in l]).buffer(w['w'] / 2 + w['sw'], cap_style=2, quad_segs=3) for w, l in fv if w['sw'] and len(l) > 1]))
    median = make(unary_union([make(major_u.buffer(5.5, quad_segs=2).buffer(-5.7, quad_segs=2)), cs_park])).difference(asphalt.buffer(0.4))
    median = unary_union([p for p in polys(median) if p.area > 40])
    pav = make(unary_union([LineString(w['l']).buffer(w['w'] / 2, cap_style=1, quad_segs=2) for w in ways if w['h'] in PATHS and not w['tun']]))
    raised_u = make(unary_union(buf(raised, 1))) if raised else Polygon()
    railbed = make(unary_union([LineString(r['l']).buffer(2.7, cap_style=2, quad_segs=2) for r in rails])) if rails else Polygon()
    roads_all = make(unary_union([walks, asphalt, raised_u, railbed.buffer(4)]))
    print('road unions ok')

    # ---------------------------------------------------------------- mapped buildings
    zones = [(r[0], k) for k in ('residential', 'industrial', 'commercial', 'retail', 'school', 'hospital', 'construction') for r in area[k]]
    ztree = STRtree([z[0] for z in zones]) if zones else None
    def zone_at(pt):
        ks = {zones[i][1] for i in ztree.query(pt) if zones[i][0].contains(pt)} if ztree else set()
        for k in ('school', 'hospital', 'industrial', 'commercial', 'retail', 'residential', 'construction'):
            if k in ks: return k
    blds, bpolys = [], []
    stats = collections.Counter()
    museum_ground = [r[0] for r in [] ]
    for e in A:
        if e['id'] == 345563237: museum_ground.append(C.poly(e))
    drawn = [rect(*r_) for r_ in DRAWN] if city else []; bpolys += drawn
    # heights the map leaves out, from the satellite outlines lying on each building
    f_ = os.path.join(os.path.dirname(raw.rstrip('/')), 'atlas', 'city.json'); recs = json.load(open(f_)) if city and os.path.exists(f_) else []; rg = [make(Polygon(np.array(r_[5]).reshape(-1, 2) / 10)) for r_ in recs]; rt_ = STRtree(rg) if rg else None; chk = []
    def seen_height(pp):
        if rt_ is None: return None
        w_ = [(pp.intersection(rg[i]).area, recs[i][0]) for i in rt_.query(pp)]; w_ = [q_ for q_ in w_ if q_[0] > 4]; tot = sum(q_[0] for q_ in w_)
        if tot < .35 * pp.area: return None
        top = max(q_[1] for q_ in w_ if q_[0] > .12 * tot); w_ = [q_ for q_ in w_ if q_[1] > .45 * top]      # yards and sheds on the same plot do not pull the building down
        return float(np.interp(sum(q_[0] * q_[1] for q_ in w_) / sum(q_[0] for q_ in w_), *atlas.LIFT))
    for e in B:
        t = e['tags']; nm = t.get('name', '')
        p = C.poly(e)
        if p is None: continue
        ps = polys(p); 
        if t.get('building') in ('no', 'ruins') and p.area > 3000: continue
        for pp in ps:
            if pp.area < 8 or not C.ext.contains(pp.centroid): continue
            if e['id'] in SKIP or (museum_ground and museum_ground[0].contains(pp.centroid)):
                bpolys.append(pp); drawn.append(pp); continue
            pp = make(pp.simplify(0.25)); 
            if pp.geom_type != 'Polygon': continue
            c = pp.centroid; z = zone_at(c); bt = t.get('building', 'yes'); a = pp.area; ob = obb(pp)
            if ob is None: continue
            depth, length = min(ob[2], ob[3]), max(ob[2], ob[3]); r = h01(e['id'])
            src = 'e'; ht = None; core = math.hypot(c.x, c.y) < 5000
            style = 'office'
            if any(k in nm for k in HISTORIC): style = 'historic'; ht = 6.5 if '阁' not in nm and '楼' not in nm else 10
            elif bt in ('industrial', 'warehouse') or z == 'industrial':
                style = 'shed' if a > 900 or bt == 'warehouse' else 'plain'; ht = 9 + 5 * r if style == 'shed' else 12 + 4 * int(r * 3)
            elif bt in ('apartments', 'residential', 'dormitory', 'house', 'terrace') or z == 'residential':
                if a < 70: style, ht = 'plain', 3.6
                elif depth < 14.6 and bt != 'apartments' or bt == 'dormitory': style, ht = 'walkup', 2.9 * (5 + int(r * 2)) + 1.2
                elif a > 3200: style, ht = 'retail', 12 + 6 * r
                else:
                    style = 'tower' if (length < 75 and (a > 330) and r > .3) else 'walkup'
                    ht = 2.95 * (11 + int(r * 22)) if style == 'tower' else 18.6
                if bt == 'terrace': style, ht = 'village', 5.5
            elif bt in ('school', 'college', 'university', 'kindergarten') or z == 'school': style, ht = 'school', 3.7 * (4 + int(r * 2.4)) if a > 250 else 4.5
            elif bt == 'hospital' or z == 'hospital':
                style = 'school'; ht = 48 if ('住院' in nm or '病房' in nm or '外科' in nm) else 16 + 10 * r
            elif bt == 'retail' or t.get('shop') or z == 'retail': style, ht = 'retail', 11 + 9 * r
            elif bt in ('stadium', 'grandstand'): style, ht = 'school', 16
            elif bt == 'carport' or bt == 'garage': style, ht = 'plain', 3.2
            elif '大厦' in nm or bt == 'office': style, ht = ('glass' if r > .72 else 'office'), 42 + 34 * h01(e['id'], 'x')
            elif a < 90: style, ht = 'plain', 3.8
            elif a > 3500: style, ht = ('retail', 14 + 8 * r) if core else ('shed', 10 + 4 * r)
            elif bt == 'commercial' or z == 'commercial': style, ht = ('office' if r < .82 else 'glass'), 16 + 44 * h01(e['id'], 'c') * (1 if a < 2200 else .4)
            else: style, ht = ('office' if r < .5 else 'walkup'), 3.3 * (4 + int(r * 5))
            if t.get('building:levels'):
                try:
                    n = max(int(float(v)) for v in t['building:levels'].replace(',', ';').replace('-', ';').split(';') if v); src = 'd'
                    ht = max(3.5, n * (2.95 if style in ('walkup', 'tower') else 3.6) + 1)
                    if style == 'walkup' and n > 9: style = 'tower'
                except ValueError: pass
            hm = seen_height(pp) if a > 90 and style != 'historic' else None
            if hm and src == 'd': chk.append((ht, hm))
            elif hm:
                ht = hm
                if style == 'shed': ht = min(max(ht, 5), 16)
                elif style == 'retail': ht = min(ht, 34)
                elif style == 'tower' and ht < 29: style = 'walkup' if depth < 17 else 'office'
                elif style == 'walkup' and ht > 31: style = 'tower' if a > 280 and depth > 9 else 'office'
                elif style == 'plain' and ht > 9: style = 'walkup' if depth < 15 and z == 'residential' else 'office'
                elif style == 'glass' and ht < 22: style = 'office'
                if style in ('walkup', 'tower'): ht = max(1, round((ht - 1.1) / 2.95)) * 2.95 + 1.1
                elif style in ('office', 'glass', 'school'): ht = max(1, round((ht - .9) / 3.6)) * 3.6 + .9
                src = 'm'
            if nm in NAMED: ht, src = NAMED[nm]; style = style if style != 'walkup' else 'office'
            if t.get('height'):
                try: ht = float(t['height'].replace('m', '').strip()); src = 'd'
                except ValueError: pass
            if nm.endswith('大厦') and h01(nm) > .7 and style == 'office': style = 'glass'
            if '水印公寓' in nm or '公寓' in nm and ht > 30: style = 'tower'
            if '万达中心' in nm: style = 'glass'
            if e['id'] in BY_ID: style, ht, src = BY_ID[e['id']]
            if city and 7900 < c.x < 8250 and -5900 < c.y < -5450: style, ht = 'historic', 5.6
            if city and 2560 < c.x < 3080 and 565 < c.y < 715: style, ht = 'plain', 7      # raised walkways of the culture centre
            if city and -2965 < c.x < -2775 and 1060 < c.y < 1165: style, ht = 'plain', 4.2      # low arcades on the station square
            if city and -2480 < c.x < -2140 and -890 < c.y < -585: style, ht = 'historic', min(ht, 9.5)   # rebuilt old quarter round Shihu Garden
            if city:      # office towers south of the Rainbow Bridge, measured in a photograph
                for x_, z_, h_ in ((-1422, 694, 119), (-1371, 694, 116), (-1392, 752, 126)):
                    if math.hypot(c.x - x_, c.y - z_) < 11: style, ht = 'office', h_; print('measured', round(c.x), round(c.y), h_)
            stats[style, src] += 1
            ring = [list(pp.exterior.coords)[:-1]] + [list(i.coords)[:-1] for i in pp.interiors if Polygon(i).area > 25]
            # exterior counter-clockwise as seen from above in (x, z), holes reversed
            ring[0] = orient(ring[0], True); ring[1:] = [orient(i, False) for i in ring[1:]]
            blds.append((style, round(ht, 1), src, nm if len(nm) > 2 else '', ring, e['id'])); bpolys.append(pp)
    print('mapped buildings', len(blds), stats)
    if chk: q_ = np.array(chk); q_ = q_[q_[:, 0] > 6]; print('heights seen from space against documented ones:', len(q_), 'buildings, median ratio %.2f, half of them within %.1f m' % (np.median(q_[:, 1] / q_[:, 0]), np.median(np.abs(q_[:, 1] - q_[:, 0]))))
    # ---------------------------------------------------------------- buildings traced from satellite photographs, where the map has none
    small0 = [LineString(w['l']).buffer(60, quad_segs=1) for w in ways if w['h'] in ('residential', 'unclassified', 'living_street')]
    zres = [(p, nm) for p, nm, t, i in area['residential']]; zt = STRtree([p for p, _ in zres]) if zres else None
    def village_at(c, z, red):       # low houses in rows: named villages, and anything low and unzoned outside the inner city
        if z in ('industrial', 'commercial', 'retail', 'school', 'hospital'): return False
        if z == 'residential': return any('村' in zres[i][1] or '庄' in zres[i][1] or red or math.hypot(c.x, c.y) > 5500 for i in zt.query(c) if zres[i][0].contains(c))
        return True
    if city: json.dump([[round(v, 1) for q_ in g_.exterior.coords[:-1] for v in q_] for g_ in drawn], open(os.path.join(os.path.dirname(raw.rstrip('/')), 'drawn.json'), 'w'))      # for tools/build_parking.py
    PRECINCTS = [box(-2322, -824, -2224, -734), box(-2362, -905, -2288, -822), box(2560, 440, 3110, 900), box(2356, -985, 2815, -540), box(2440, -540, 2625, -385), Polygon([(-1950, -505), (-1895, -505), (-1895, -330), (-1890, -200), (-1840, -100), (-1800, -20), (-2045, -20), (-1996, -200), (-1966, -340)]), box(-2175, -385, -2005, -178), box(-1818, -465, -1737, -256), box(-1702, -56, -1664, -20), box(-1625, -30, -1575, 20), box(-1500, 370, -1330, 460), box(-1830, -780, -1690, -660), box(2590, -110, 2920, 175), box(-3110, 1080, -2780, 1470),
                 box(-5760, -2590, -5290, -2200), box(-1790, -130, -1670, -30), box(7900, -5900, 8250, -5450), box(-1960, -790, -1860, -700), box(-2490, -900, -2120, -570), box(2600, 185, 2925, 470), Point(-1455, 222).buffer(90), box(-1390, 305, -1355, 370), box(-1641, -42, -1511, 80)] if city else []
    keep_ = PRECINCTS + [p for k in ('themepark', 'pitch', 'track', 'plaza', 'salt') for r_ in area[k] for p in polys(r_[0])] + [p for p in polys(clear)]
    photo = atlas.Photo(os.path.dirname(raw.rstrip('/'))) if city and os.path.exists(os.path.join(os.path.dirname(raw.rstrip('/')), 'atlas', 'photo.jpg')) else None
    aboxes, aouts, ashapes = atlas.place(os.path.join(os.path.dirname(raw.rstrip('/')), 'atlas', 'city.json' if city else 'binhai.json'), C.ext, bpolys, asphalt, railbed, water, keep_, zone_at, village_at, photo)
    if city:      # the low houses left in the old walled town have grey tiled roofs (photographs of Songyuanzi Street)
        aboxes = [('historic', *b[1:6], min(b[6], 5), *b[7:]) if b[0] in ('village', 'plain') and b[6] < 7 and -2570 < b[1] < -1980 and -760 < b[2] < 30 else b for b in aboxes]
    if city:      # what stands in a city park is a kiosk or a lavatory, not a farmhouse with a red gate
        pk_ = [p for r_ in area['park'] for p in polys(r_[0]) if p.area > 1500]; pt_ = STRtree(pk_); nv_ = 0
        for i_, b in enumerate(aboxes):
            if b[0] == 'village' and math.hypot(b[1], b[2]) < 9000 and len(pt_.query(Point(b[1], b[2]), predicate='within')): aboxes[i_] = ['plain', *b[1:6], min(b[6], 4.6), *b[7:]]; nv_ += 1
        print('houses in parks made plain', nv_)
        iv_ = [i_ for i_, b in enumerate(aboxes) if b[0] == 'village']; lone = 0      # nor is a low house that stands alone among the city's blocks
        if iv_:
            P_ = shapely.points([aboxes[i_][1:3] for i_ in iv_]); q_ = STRtree(P_).query(P_, predicate='dwithin', distance=75); n_ = np.bincount(q_[0], minlength=len(iv_))
            for k, i_ in enumerate(iv_):
                b = aboxes[i_]
                if n_[k] < 8 and math.hypot(b[1] + 200, b[2]) < 6500: aboxes[i_] = ['plain', *b[1:6], min(b[6], 5), *b[7:]]; lone += 1
            print('village houses', len(iv_), 'standing alone in the city, made plain', lone)
    walls, k_ = {}, lambda p: (round(p[0]), round(p[1]))
    if city:      # forecourt of No. 2 People's Hospital: rows of parked cars in front of the old house, slabs before the new one
        area['parking'].append((box(519, -99, 582, -57), {})); area['plaza'].append((box(582, -98, 646, -53), {}))
    if city:      # measured in photographs from the river and from the big wheel: (x, z) -> metres, style (None: drawn by hand in js/landmarks.js)
        TALL = {(540, -165): ("walkup", 20),  (-2284, 224): ("tower", 100), (-2335, 174): ("office", 84), (-1560, -15): ("walkup", 24), (-1558, 56): ("walkup", 26), (-1647, 7): ("walkup", 21),
                (2438, -1334): ("tower", 82, 0xed9), (2459, -1280): ("tower", 82, 0xfea), (2377, -1453): ("tower", 95, 0xb98), (2570, -1340): ("tower", 70, 0xcbb), (2797, -1357): ("tower", 75, 0xdca), (3641, -1176): ("office", 95, 0x888), (3633, -1127): ("tower", 86, 0x876), (3607, -1240): ("office", 86, 0x877),
                (2724, -1308): ("tower", 75, 0xdca), (3024, -875): ("tower", 56, 0xddc), (2972, -945): ("retail", 12), (3159, -1112): (None, 0),
                (1614, -271): ("office", 98), (1482, -420): ("office", 86), (2491, -343): (None, 0), (2497, -244): ("tower", 80, 0x976), (2251, 26): ("office", 63, 0xed9), (2146, 40): ("tower", 64), (2247, -1028): ("walkup", 18.8),
                (2200, -960): (None, 0), (2394, -1024): (None, 0), (3141, -1493): (None, 0), (1937, -1317): (None, 0)}; seen = set()          # a third value is the colour of the walls
        al = [b[2] for b in aouts] + [rect(*b[1:6]) for b in aboxes]; at_ = STRtree(al); near_ = {}
        for (x_, z_) in TALL:      # nothing right on the spot: take the nearest sizeable building within 18 m
            c_ = [i for i in at_.query(Point(x_, z_).buffer(18)) if al[i].area > 170]
            if not any(al[i].buffer(3).contains(Point(x_, z_)) for i in c_) and c_: near_[id(al[min(c_, key=lambda i: al[i].distance(Point(x_, z_)))])] = (x_, z_)
        print('matched to a neighbour', len(near_)); nk = {(round(g_.centroid.x, 1), round(g_.centroid.y, 1)): v for g_ in al for v in [near_.get(id(g_))] if v}
        def tall(x, z, g=None):
            if g is not None and (round(g.centroid.x, 1), round(g.centroid.y, 1)) in nk: v = nk[round(g.centroid.x, 1), round(g.centroid.y, 1)]; seen.add(v); return TALL[v]
            for (x_, z_), v in TALL.items():
                if math.hypot(x - x_, z - z_) < 5 or g is not None and g.buffer(3).contains(Point(x_, z_)): seen.add((x_, z_)); return v
        for k, b in enumerate(aouts):
            r_ = b[2].exterior.coords[:-1]; v = tall(sum(p[0] for p in r_) / len(r_), sum(p[1] for p in r_) / len(r_), b[2])
            if v: aouts[k] = v[:2] + tuple(b[2:]); walls[k_(b[2].exterior.coords[0])] = v[2:]
        for b in aboxes:
            v = tall(b[1], b[2], rect(*b[1:6]) if len(b) > 6 else None)
            if v: b[0], b[6] = v[:2]; walls[k_(b[1:3])] = v[2:]
        aouts = [b for b in aouts if b[0]]; aboxes = [b for b in aboxes if b[0]]; print('not found', set(TALL) - seen)
        for b in aboxes:
            if math.hypot(b[1] - 2797, b[2] + 1357) < 5: b[1], b[3] = 2806, 186; walls[k_(b[1:3])] = (0xdca,)
        tan_ = next((b[3] for b in aouts if b[2].contains(Point(1614, -271))), 0xba9); brown = 0x865
        for w_, *b in ((0xba9, 'office', 1609, -392, 100, 24, 1.55, 110, tan_), (0x975, 'tower', 1920, -1321, 46, 17, -.03, 112, brown), (0x975, 'tower', 1888, -1320, 17, 15, -.03, 68, brown), (0x865, 'tower', 1988, -1321, 46, 17, -.03, 94, brown),
                       (0xccc, 'tower', 3025, -938, 70, 17, 0, 57, 0xaa9), (0xa87, 'tower', 2514, -343, 48, 17, -.01, 68, 0x987), (0xa87, 'tower', 2464, -343, 48, 17, -.01, 68, 0x987), (0xccb, 'office', 2489, -343, 9, 11, -.01, 52, 0x998), (0xeee, 'tower', 3168, -1150, 72, 16, .01, 88, 0xccb), (0xeee, 'tower', 3166, -1082, 84, 16, .01, 55, 0xccb), (0xddd, 'office', 3126, -1115, 14, 52, .01, 12, 0xaaa)): aboxes.append(b); walls[k_(b[1:3])] = (w_,)
    built = atlas.Grid(os.path.dirname(raw.rstrip('/'))) if city and aboxes else None; nosm = len(bpolys); bpolys = bpolys + ashapes
    btree = STRtree(bpolys) if bpolys else None

    # ---------------------------------------------------------------- blocks and infill
    parkU, woodU, pitchU, plazaU, parkingU, railU, closedU = [U(k) for k in ('park', 'wood', 'pitch', 'plaza', 'parking', 'railway', 'closed')]
    ovals, bright, vil_ok = [], Polygon(), None
    if city and photo:               # running tracks found in the photographs; bright factory yards; a colour test for guessed village houses
        for x, z, a, l, r in json.load(open(os.path.join(os.path.dirname(raw.rstrip('/')), 'atlas', 'tracks.json'))):
            u = np.array([math.cos(a), math.sin(a)]) * l; ln = LineString([(x - u[0], z - u[1]), (x + u[0], z + u[1])]); p = ln.buffer(r + 9.8, quad_segs=10)
            if any(p.intersects(t_[0]) for t_ in area['track']) or not C.ext.contains(p): continue
            area['track'].append((p, '', {}, 0)); area['pitch'] = [t_ for t_ in area['pitch'] if t_[0].intersection(p).area < .3 * t_[0].area]; area['pitch'].append((ln.buffer(r - .3, quad_segs=10), '', {'sport': 'soccer', 'oval': (x, z, a, l, r)}, 0)); ovals.append((x, z, a, l, r))
        print('running tracks from the photographs', len(ovals)); import cv2; pic = cv2.blur(photo.a, (5, 5)).astype(int); m_ = photo.m
        jj, ii = np.where((pic[..., 0] > 205) & (pic[..., 0] - pic[..., 2] < 44) & (built.a > 165)); bright = make(unary_union([box(m_['x0'] + i * 10 - .1, m_['z0'] + j * 10 - .1, m_['x0'] + i * 10 + 10.1, m_['z0'] + j * 10 + 10.1) for i, j in zip(ii, jj)]).buffer(-15).buffer(15))
        def vil_ok(x, z): c = pic[min(max(int((z - m_['z0']) / 10), 0), m_['h'] - 1), min(max(int((x - m_['x0']) / 10), 0), m_['w'] - 1)]; return 100 < c[0] < 226 and c[0] - c[2] > 24 and c[0] > 1.02 * c[1]
        print('bright yards', round(bright.area / 1e6, 2), 'km2'); pitchU = U('pitch')
    themeU, trackU, apronU, saltU = U('themepark'), U('track'), U('apron'), U('salt')
    bU = make(unary_union([b.buffer(9) for b in bpolys])) if bpolys else Polygon()
    block_out = make(unary_union([roads_all, water.buffer(9), parkU, woodU, pitchU.buffer(4), trackU.buffer(3), plazaU, railU, closedU, themeU, bU, saltU]))
    if city:   # the old quarter is tagged as a theme park; it gets houses, not rides
        themeU = make(themeU.difference(box(-2490, -900, -2120, -570))); block_out = make(unary_union([roads_all, water.buffer(9), parkU, woodU, pitchU.buffer(4), trackU.buffer(3), plazaU, railU, closedU, themeU, bU, saltU]))
    if city:   # keep hand-modelled precincts clear
        block_out = make(unary_union([block_out, box(-2322, -824, -2224, -734), box(-2362, -905, -2288, -822), box(2560, 440, 3110, 900), box(2356, -985, 2815, -540), box(2440, -540, 2625, -385), Polygon([(-1950, -505), (-1895, -505), (-1895, -330), (-1890, -200), (-1840, -100), (-1800, -20), (-2045, -20), (-1996, -200), (-1966, -340)]), box(-2175, -385, -2005, -178), box(-1818, -465, -1737, -256), box(-1702, -56, -1664, -20), box(-1625, -30, -1575, 20),
                                      box(-1500, 370, -1330, 460), box(-1830, -780, -1690, -660), box(2590, -110, 2920, 175), box(-3110, 1080, -2780, 1470),
                                      box(-5760, -2590, -5290, -2200), box(-1790, -130, -1670, -30), box(7900, -5900, 8250, -5450), box(-1960, -790, -1860, -700)]))
    bo = atlas.tiled(block_out, C.ext.buffer(500), 300); bot = STRtree(bo)
    def less(p):                     # the part of a block that is still free
        hit = bot.query(p); return p.difference(unary_union([bo[i] for i in hit])) if len(hit) else p
    infill, extras = [], []   # infill: (style, cx, cz, w, d, ang, h)
    taken = []
    INF = collections.Counter()

    def rows(avail, ang, w, d, h, gap, side, style, jitter=0, keep=1.0, cap=9999):
        """lay rows of w x d slabs across a polygon"""
        n = 0
        for part in polys(avail):
            if part.area < w * d * 1.4: continue
            c = part.centroid; rp = affinity.rotate(part, -math.degrees(ang), origin=(c.x, c.y)); x0, z0, x1, z1 = rp.bounds; pr = prep(part)
            nz = int((z1 - z0) // (d + gap)); nx = int((x1 - x0) // (w + side))
            if nz < 1 or nx < 1: nz, nx = max(1, nz), max(1, nx)
            oz = ((z1 - z0) - nz * (d + gap) + gap) / 2; ox = ((x1 - x0) - nx * (w + side) + side) / 2
            for j in range(nz):
                for i in range(nx):
                    if rng.random() > keep: continue
                    px = x0 + ox + i * (w + side) + w / 2 - c.x; pz = z0 + oz + j * (d + gap) + d / 2 - c.y
                    cx = c.x + px * math.cos(ang) - pz * math.sin(ang); cz = c.y + px * math.sin(ang) + pz * math.cos(ang)
                    if style == 'village' and vil_ok and not vil_ok(cx, cz): INF['village refused'] += 1; continue
                    r = rect(cx, cz, w, d, ang)
                    if not pr.contains(r):
                        # try a half-length slab before giving up
                        ok = False
                        for f in (-.25, .25):
                            hx, hz = cx + f * w * math.cos(ang), cz + f * w * math.sin(ang); r2 = rect(hx, hz, w / 2, d, ang)
                            if w / 2 >= 14 and pr.contains(r2): infill.append((style, hx, hz, w / 2, d, ang, h + jitter * rng.randint(0, 2))); taken.append(r2); n += 1; ok = True; break
                        continue
                    infill.append((style, cx, cz, w, d, ang, h + jitter * rng.randint(0, 2))); taken.append(r); n += 1
                    if n >= cap: return n
        return n

    def shape(p):
        o = obb(p)
        return o[4] if o and abs(o[4]) < math.radians(24) else 0.0

    def housing(p, nm, ident):
        av = make(less(p)).buffer(-3.5)
        if av.is_empty or av.area < 500: return
        c = p.centroid; dist = math.hypot(c.x + 200, c.y); r = h01(ident, nm); ang = shape(p)
        old = any(k in nm for k in ('宿舍', '公寓区', '家属', '社区')) or r < (.62 if dist < 3500 else .34)
        if '村' in nm: village(p); return
        if '花园' in nm or '名都' in nm or '豪庭' in nm or '国际' in nm or '府' in nm: old = r < .2
        if '别墅' in nm: rows(av, ang, 14, 11, 8.5, 12, 9, 'villa'); return
        if old:
            fl = 5 if h01(ident, 'f') < .35 else 6; u = 3 + int(h01(ident, 'u') * 3)
            n = rows(av, ang, 15.5 * u, 11.5, fl * 2.9 + 1.2, 19 + 3 * h01(ident, 'g'), 9, 'walkup', keep=.97)
        else:
            t = h01(ident, 't')
            if t < .3: n = rows(av, ang, 46, 14, 11 * 2.95 + 1, 29, 14, 'tower', jitter=0, keep=.95)
            elif t < .72: n = rows(av, ang, 42 if t < .5 else 34, 15.5, 2.95 * (18 + int(t * 14)) + 1, 40, 19, 'tower', jitter=2.95 * 2, keep=.92)
            else: n = rows(av, ang, 31, 17.5, 2.95 * (27 + int(t * 7)) + 1, 47, 27, 'tower', jitter=2.95, keep=.9)
        INF['res'] += n

    def village(p):
        av = make(less(p)).buffer(-2)
        INF['village'] += rows(av, shape(p), 13, 6.2, 3.4, 8.8, 1.6, 'village', keep=.9)

    def commercial(p, nm, ident, tall=1.0):
        av = make(less(p)).buffer(-5)
        for part in polys(av):
            if part.area < 500: continue
            ang = shape(part); r = h01(ident, part.area)
            k = rows(part, ang, 38, 24, (30 + 50 * r) * tall, 24, 20, 'glass' if r > .55 else 'office', jitter=8, keep=.72)
            if not k: rows(part, ang, 22, 15, 16 + 12 * r, 14, 10, 'office', keep=.9)
            INF['com'] += k

    def industrial(p, ident):
        av = make(less(p)).buffer(-7)
        for part in polys(av):
            if part.area < 900: continue
            r = h01(ident, part.area); ang = shape(part)
            w, d = (92, 46) if part.area > 26000 else ((62, 30) if part.area > 8000 else (34, 18))
            k = rows(part, ang, w, d, 9 + 4 * r, 15, 14, 'shed', keep=.86); INF['ind'] += k

    for k in ('residential',):
        for p, nm, t, i in area[k]:
            for pp in polys(p):
                inside = sum(bpolys[j].area for j in btree.query(pp) if pp.contains(bpolys[j].centroid)) if btree else 0
                if inside > .07 * pp.area: continue
                housing(pp, nm, i)
    for p, nm, t, i in area['commercial']:
        if i == 1381196633:            # shopping lanes beside the City God Temple: low, grey-tiled
            for pp in polys(p): INF['com'] += rows(pp, .045, 21, 9, 7.6, 3.5, 5.5, 'historic', keep=1)
            continue
        for pp in polys(p):
            if btree and sum(bpolys[j].area for j in btree.query(pp) if pp.contains(bpolys[j].centroid)) > .12 * pp.area: continue
            commercial(pp, nm, i)
    for p, nm, t, i in area['retail']:
        for pp in polys(p):
            av = make(less(pp)).buffer(-5); INF['ret'] += rows(av, shape(pp), 48, 26, 13, 16, 12, 'retail', keep=.85)
    for p, nm, t, i in area['industrial']:
        if i == 410844529 or t.get('power') == 'substation' or t.get('amenity') == 'fuel': continue          # the power station is built by hand
        for pp in polys(p):
            if btree and sum(bpolys[j].area for j in btree.query(pp) if pp.contains(bpolys[j].centroid)) > .12 * pp.area: continue
            industrial(pp, i)
    for p, nm, t, i in area['school'] + area['hospital']:
        for pp in polys(p):
            if btree and sum(bpolys[j].area for j in btree.query(pp) if pp.contains(bpolys[j].centroid)) > .05 * pp.area: continue
            av = make(less(pp)).buffer(-6); INF['sch'] += rows(av, shape(pp), 58, 13, 18.5, 26, 16, 'school', keep=.8, cap=7)
    cranes = []
    for p, nm, t, i in area['construction']:
        for pp in polys(p):
            if h01(i, 'c') > .42 or pp.area < 6000: continue
            av = make(less(pp)).buffer(-8); n0 = len(infill)
            rows(av, shape(pp), 34, 16, 2.95 * (6 + int(h01(i, 'h') * 20)), 42, 24, 'site', jitter=2.95 * 3, keep=.75, cap=10)
            for b in infill[n0:][::3]: cranes.append((b[1] + 17, b[2] + 14, b[6] + 22, h01(b[1]) * 6.28))
    print('zoned infill', len(infill), INF)

    if city:       # courtyard houses in the old quarter, which the map leaves blank
        for e in A:
            if e['type'] == 'way' and e['tags'].get('name') == '十笏园文化街区':
                av = make(less(Polygon(C.line(e['geometry'])))).buffer(-3); n0 = len(infill)
                rows(av, math.radians(4.2), 15, 7.2, 4.6, 6.4, 2.6, 'historic', keep=.97); INF['old'] += len(infill) - n0

    # blocks with no land use: villages, unnamed inner-city housing, or fields
    known = make(unary_union([r[0] for k in ('residential', 'industrial', 'commercial', 'retail', 'construction', 'school', 'hospital', 'closed', 'park', 'wood', 'plaza', 'railway', 'themepark', 'salt') for r in area[k]] + [water]))
    small = [LineString(w['l']) for w in ways if w['h'] in ('residential', 'unclassified', 'service', 'living_street', 'footway', 'path')]
    gap = make(C.ext.difference(unary_union([known, roads_all, bU])))
    urban_known = [r[0] for k in ('residential', 'commercial', 'retail', 'school', 'hospital') for r in area[k]]
    core_env = make(unary_union(urban_known).buffer(170, quad_segs=2).buffer(-170, quad_segs=2)) if urban_known else Polygon()
    stree = STRtree(small) if small else None
    village_z, urban_z = [], []
    minor_env = make(unary_union([l.buffer(38, quad_segs=1) for l in small if not known.contains(l.centroid)]).buffer(20, quad_segs=1).buffer(-34, quad_segs=1)) if small and city else Polygon()
    pc = prep(core_env)
    for part in polys(gap.buffer(-1)):
        if part.area < 700: continue
        c = part.representative_point(); inner = city and -3700 < c.x < 5400 and -3000 < c.y < 2600
        if inner and part.area < 420000 and (pc.contains(c) or part.area < 160000): urban_z.append(part)
        else:
            v = make(part.intersection(minor_env))
            for vp in polys(v):
                if vp.area > 2500: village_z.append(vp)
    for n, p in enumerate(urban_z):
        r = h01(n, round(p.area)); c = p.centroid
        west = c.x < -1000 and c.y > 0     # old quarter south-west of the river is mostly low
        if west and r < .5: village(p)
        elif r < .8: housing(p, '社区' if r < .6 else '', 'z%d' % n)
        else: commercial(p, '', 'z%d' % n, .8)
    for p in village_z: village(p)
    print('with unzoned infill', len(infill), INF, 'villages', len(village_z), 'urban blocks', len(urban_z))

    # drop anything that still touches a mapped building or an earlier infill block
    kept, ktree = [], STRtree(taken)
    dead = set()
    for i, r in enumerate(taken):
        if i in dead: continue
        for j in ktree.query(r):
            if j > i and j not in dead and taken[j].intersects(r): dead.add(int(j))
    assert len(taken) == len(infill)
    infill = [b for i, b in enumerate(infill) if i not in dead]; taken = [b for i, b in enumerate(taken) if i not in dead]
    ok = [not (city and (-1282 < b[1] < -1225 and 312 < b[2] < 360 or -2112 < b[1] < -2070 and -166 < b[2] < -114)) for b in infill]; infill = [b for b, k in zip(infill, ok) if k]; taken = [b for b, k in zip(taken, ok) if k]   # drawn from photographs instead
    print('infill after overlap check', len(infill), 'dropped', len(dead))
    if built:                        # a guess stays only where the photographs of 2026 show something built and nobody has traced it
        ok = [b[0] in ('site', 'historic') or built.at(b[1], b[2]) > .62 for b in infill]; infill = [b for b, k in zip(infill, ok) if k]; taken = [b for b, k in zip(taken, ok) if k]; print('infill the photographs agree with', len(infill), collections.Counter(b[0] for b in infill))

    if built:                        # newer blocks: the photographs of 2026 show buildings, neither the map nor the tracing has them
        shade = atlas.Grid(os.path.dirname(raw.rstrip('/')), 'shade'); knownb = STRtree([b.buffer(24, quad_segs=1) for b in bpolys + taken]); m_ = built.m; cells = []
        not_here = [q0 for g in (roads_all, water.buffer(10), parkU, woodU, plazaU, pitchU.buffer(5), trackU.buffer(5), railU, make(closedU.difference(bright)), themeU, parkingU, U('industrial')) for q0 in atlas.tiled(g, C.ext, 300)] + PRECINCTS; nt = STRtree(not_here)
        jj, ii = np.where(built.a > 165); X_ = m_['x0'] + (ii + .5) * m_['m']; Z_ = m_['z0'] + (jj + .5) * m_['m']; in_ = shapely.contains_xy(C.ext, X_, Z_); X_, Z_ = X_[in_], Z_[in_]; pt = shapely.points(X_, Z_); bad = np.zeros(len(pt), bool)
        for t_ in (knownb, nt): bad[t_.query(pt, predicate='intersects')[0]] = True
        fresh = make(unary_union([box(x - 5.1, z - 5.1, x + 5.1, z + 5.1) for x, z in zip(X_[~bad], Z_[~bad])]).buffer(12, quad_segs=1).buffer(-12, quad_segs=1)); n0, cnt = len(infill), collections.Counter()
        for p in polys(fresh):
            p = make(p.difference(unary_union([not_here[i] for i in nt.query(p)]).buffer(3)))
            for pp in polys(p):
                if pp.area < 2600 or not C.ext.contains(pp): continue
                c = pp.representative_point(); r = h01(round(c.x), round(c.y)); a = shape(pp); lum = np.mean([shade.at(c.x + u, c.y + v) for u in (-30, 0, 30) for v in (-30, 0, 30)])
                if lum > .7: k = rows(pp.buffer(-4), a, 34 if r < .6 else 28, 15.5, 2.95 * (17 + int(r * 14)) + 1, 34, 14, 'tower', jitter=2.95 * 2, keep=.95); cnt['tower'] += k
                elif lum > .32: k = rows(pp.buffer(-3), a, 48, 12, 17.4, 17, 9, 'walkup', keep=.96); cnt['walkup'] += k
                elif pp.intersection(bright).area > .5 * pp.area: k = rows(pp.buffer(-3), a, 42, 19, 10.4, 15, 9, 'shed', jitter=1.6, keep=.95); cnt['workshop'] += k
                elif zone_at(c) in (None, '') and pp.area > 6000 and math.hypot(c.x, c.y) > 4500: k = rows(pp.buffer(-2), a, 13, 6.2, 3.4, 8.8, 1.6, 'village', keep=.9); cnt['village'] += k
        # small guessed houses do not stand on bare building land or concrete, which are very bright in the photograph
        def glare(b): return pic[min(max(int((b[2] - m_['z0']) / 10), 0), m_['h'] - 1), min(max(int((b[1] - m_['x0']) / 10), 0), m_['w'] - 1)][0] > (204 if math.hypot(b[1], b[2]) < 4500 else 224)
        ok = [b[0] != 'village' or not glare(b) for b in infill]; print('houses on bright ground dropped', ok.count(False)); infill = [b for b, k in zip(infill, ok) if k]; taken = [b for b, k in zip(taken, ok) if k]
        print('newer blocks seen in 2026', cnt, 'area', round(fresh.area / 1e6, 2), 'km2')

    # ---------------------------------------------------------------- vegetation
    solid = [g_.buffer(1) for b in foot_br for g_ in crossings.footprint(b)] + [b.buffer(1.8) for b in bpolys] + [b.buffer(1.5) for b in taken]
    open_pav = box(2690, 215, 2840, 432).union(Point(-1455, 222).buffer(72)).union(Polygon([(-1777.6, -100), (-1759, -40), (-1712, -40), (-1712, -100)])) if city else Polygon()
    stree2 = STRtree(solid); hard = make(unary_union([open_pav, box(-2316, -818, -2230, -738) if city else Polygon(), asphalt, raised_u.buffer(2), railbed.buffer(2), water.buffer(1), pav, pitchU, trackU, plazaU]))
    hparts = []
    for tx in range(int(C.x0 // TILE), int(C.x1 // TILE) + 1):
        for tz in range(int(C.z0 // TILE), int(C.z1 // TILE) + 1): hparts.append(box(tx * TILE, tz * TILE, (tx + 1) * TILE, (tz + 1) * TILE).intersection(hard))
    ht = STRtree(hparts); hprep = [prep(h) for h in hparts]
    trees = []
    def free(x, z):
        p = Point(x, z)
        if any(solid[i].contains(p) for i in stree2.query(p)): return False
        return not any(hprep[i].contains(p) for i in ht.query(p))
    def scatter(p, per, kind, cap=100000):
        x0, z0, x1, z1 = p.bounds; n = min(cap, int(p.area / per)); pr = prep(p); k = 0
        for _ in range(int(n * (x1 - x0) * (z1 - z0) / max(p.area, 1)) + 1):
            x, z = rng.uniform(x0, x1), rng.uniform(z0, z1)
            if pr.contains(Point(x, z)) and free(x, z): trees.append((x, z, kind if kind != 9 else (1 if rng.random() < .25 else (3 if rng.random() < .12 else 0)))); k += 1
            if k >= n: break
    def cd(p): c = p.centroid; return math.hypot(c.x, c.y)
    real = atlas.crowns(os.path.dirname(raw.rstrip('/')), 'city' if city else 'binhai')
    if real:                         # crowns seen in the 1 m canopy height map, where the ground is free
        X_, Z_, H_, E_ = real; pt = shapely.points(X_, Z_); bad = np.zeros(len(pt), bool); bad[stree2.query(pt, predicate='intersects')[0]] = True; bad[ht.query(pt, predicate='intersects')[0]] = True; bad |= ~shapely.contains_xy(C.ext, X_, Z_)
        print('crowns', len(pt), 'on buildings, roads or water', int(bad.sum()))
        for x, z, h, e in zip(X_[~bad], Z_[~bad], H_[~bad], E_[~bad]):
            r = rng.random(); trees.append((float(x), float(z), (1 if e > .75 or r < .3 * e else 2 if h > 10.5 and r < .5 else 3 if h < 4.5 and r > .95 else 0) + 10 * int(round(min(24, max(2.5, h * (.95 + .15 * r)))))))
        crown_t = STRtree([Point(t[0], t[1]) for t in trees]); green_g = atlas.Grid(os.path.dirname(raw.rstrip('/')), 'green') if city else None
    if real and green_g:             # parks and banks planted since the height map: trees where the photographs of May 2026 are deep green
        banks_ = make(water.buffer(45).difference(water.buffer(3))); add = []
        for g in [r_[0] for k in ('park', 'wood', 'themepark') for r_ in area[k]] + polys(banks_):
            for pp in polys(g):
                x0, z0, x1, z1 = pp.bounds; pr = prep(pp)
                for _ in range(int((x1 - x0) * (z1 - z0) / 62)):
                    x, z = rng.uniform(x0, x1), rng.uniform(z0, z1); v = green_g.at(x, z)
                    if v < .5 or rng.random() > (v - .42) * 2.4 or not pr.contains(Point(x, z)): continue
                    add.append((x, z))
        ap = shapely.points([a_[0] for a_ in add], [a_[1] for a_ in add]); bad = np.zeros(len(add), bool)
        for t_ in (stree2, ht): bad[t_.query(ap, predicate='intersects')[0]] = True
        bad[crown_t.query(ap, predicate='dwithin', distance=4.2)[0]] = True; grid_ = set()
        for (x, z), b_ in zip(add, bad):
            k = (int(x // 4.5), int(z // 4.5))
            if b_ or k in grid_: continue
            grid_.add(k); trees.append((x, z, 9 if False else (2 if rng.random() < .2 else 1 if rng.random() < .12 else 3 if rng.random() < .05 else 0)))
        print('trees added where the photographs are green', len(grid_))
    seen = area if not real else collections.defaultdict(list)      # without the canopy map, trees are scattered over parks and yards
    for p, nm, t, i in seen['park']:
        for pp in polys(p):
            if t.get('natural') == 'scrub': scatter(pp, 900, 2)
            else: scatter(pp, 105 if cd(pp) < 4200 else 210, 9, 2600)
    for p, *_ in seen['wood']:
        for pp in polys(p): scatter(pp, 130, 9, 1500)
    np_ = len(trees)
    for p, nm, t, i in seen['residential']:
        for pp in polys(p): scatter(pp, 330 if cd(pp) < 4500 else 620, 0, 220)
    for k in ('school', 'hospital', 'commercial', 'themepark'):
        for p, *_ in seen[k]:
            for pp in polys(p): scatter(pp, 300 if k != 'themepark' else 85, 0 if k != 'themepark' else 9, 400 if k != 'themepark' else 1700)
    for p in (village_z if not real else []): scatter(p, 420, 0, 120)
    nr = len(trees)
    for w, l in maj + [x for x in mino if x[0]['h'] in ('residential', 'unclassified')]:
        if w['h'].endswith('_link') or w['h'] == 'motorway' or len(l) < 2: continue
        ls = LineString([(p[0], p[1]) for p in l]); c = ls.centroid; far = math.hypot(c.x, c.y) > 5200
        if w.get('cs', 0) & 2: continue      # a side road runs there
        step = ({'primary': 11, 'trunk': 12, 'secondary': 11, 'tertiary': 13}.get(w['h'], 24) * (2.1 if far else 1)) if not green_g else 6.4      # planes and ash trees stand six metres apart in the photographs; the satellite tells which streets have them
        for side in ((1,) if w['one'] else (1, -1)):
            off = w['w'] / 2 + (1.35 if green_g and w['sw'] > 2.5 else max(1.4, w['sw'] * .45)); d = step / 2
            while d < ls.length:
                a, b = ls.interpolate(d), ls.interpolate(min(ls.length, d + 1)); L = max(1e-6, math.dist((a.x, a.y), (b.x, b.y)))
                nx, nz = -(b.y - a.y) / L, (b.x - a.x) / L     # right-hand side when x east, z south
                x, z = a.x + nx * off * side, a.y + nz * off * side
                if real and (len(crown_t.query(Point(x, z).buffer(4.5))) or green_g and green_g.at(x, z) < (.17 if w['h'] in MAJOR else .34)): d += step; continue      # a crown is there already, or the photographs show no green
                if C.ext.contains(Point(x, z)) and free(x, z): trees.append((x, z, 0 if h01(w['t'].get('name', w['h'])) < .8 else 2))
                d += step
    if green_g:                      # evergreens along the motorway, where the satellite shows green beside it
        for w, l in [(w_, w_['l']) for w_ in veh if w_['h'] == 'motorway' and not w_['br']]:
            ls = LineString([(p[0], p[1]) for p in l]); d = 4; off = w['w'] / 2 + 6.5
            while d < ls.length:
                a, b = ls.interpolate(d), ls.interpolate(min(ls.length, d + 1)); L = max(1e-6, math.dist((a.x, a.y), (b.x, b.y))); nx, nz = -(b.y - a.y) / L, (b.x - a.x) / L; d += 5.5
                for o_ in (off, off + 5):
                    x, z = a.x + nx * o_ + rng.uniform(-.7, .7), a.y + nz * o_ + rng.uniform(-.7, .7)
                    if green_g.at(x, z) > .2 and C.ext.contains(Point(x, z)) and free(x, z) and not len(crown_t.query(Point(x, z).buffer(2.2))): trees.append((x, z, 1 + 10 * int(rng.uniform(6, 10))))
    for e in X:
        if e['type'] == 'node' and e['tags'].get('natural') == 'tree': trees.append((*C.pt(e['lat'], e['lon']), 140 if e['id'] == 8170704755 else 0)); trees += [(C.pt(e['lat'], e['lon'])[0] + dx, C.pt(e['lat'], e['lon'])[1] + dz, h_) for dx, dz, h_ in ((2.1, 1.2, 120), (-1.7, -1.9, 120), (-.4, 2.6, 110))] if e['id'] == 8170704755 else []      # the old tree at the Bohai Road crossing
    if not clear.is_empty: cp = prep(clear); trees = [t for t in trees if not cp.contains(Point(t[0], t[1]))]
    print('trees park', np_, 'yards', nr - np_, 'street', len(trees) - nr)

    # ---------------------------------------------------------------- ground tiles, painted in this order
    base = C.ext.difference(water)
    allres = make(unary_union([U('residential'), U('school'), U('hospital')] + [p for p in urban_z]))
    allvil = make(unary_union(village_z)) if village_z else Polygon()
    allcom = make(unary_union([U('commercial'), U('retail')]))
    inner_green = box(-3700, -3000, 5400, 2600).difference(water) if city else Polygon()
    def pset(p): return p.difference(water) if not p.is_empty else p
    marked = [(p, t) for p, nm, t, i in area['pitch']]
    green_p = make(unary_union([p for p, t in marked if t.get('sport', '') in ('soccer', 'football', 'multi', '', 'athletics')] or [Polygon()]))
    court_p = make(unary_union([p for p, t in marked if t.get('sport', '') not in ('soccer', 'football', 'multi', '', 'athletics')] or [Polygon()]))
    runway = make(unary_union([LineString(C.line(e['geometry'])).buffer(23 if e['tags']['aeroway'] == 'runway' else 9, cap_style=2) for e in X if e['type'] == 'way' and e['tags'].get('aeroway') in ('runway', 'taxiway')] or [Polygon()]))
    seen_pav = Polygon()
    if city and photo:               # squares, courts and paths inside parks and open land: bright and not green in the photographs of 2026
        import cv2; m_ = photo.m; F = 3; gr = atlas.Grid(os.path.dirname(raw.rstrip('/')), 'green').a.astype(np.float32); up = lambda A: cv2.resize(A, None, fx=F, fy=F, interpolation=cv2.INTER_CUBIC); mk = ((up(gr) < 74) & (up(photo.a[..., 0].astype(np.float32)) > 118)).astype(np.uint8)
        mk = cv2.morphologyEx(mk, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))); out_, area_ = [], 0; n_ = 50 * F
        sv = [g for g in (allvil, allres, allcom, U('industrial'), U('construction'), railU, closedU, water) if not g.is_empty]; big = [q0 for g in sv for q0 in atlas.tiled(g, C.ext, 500)]; bt = STRtree(big); gn = [q0 for g in (inner_green, parkU, woodU) if not g.is_empty for q0 in atlas.tiled(g, C.ext, 500)]; gt = STRtree(gn); pk = [q0 for g in (parkU, woodU) for q0 in atlas.tiled(g, C.ext, 500)]; pt_ = STRtree(pk)
        for J in range(0, mk.shape[0], n_):          # tile by tile, one pixel over the edge so that neighbours meet
            for I in range(0, mk.shape[1], n_):
                a_, b_ = max(0, I - 2), max(0, J - 2); sub = mk[b_:J + n_ + 2, a_:I + n_ + 2]
                if not sub.any(): continue
                tb = box(m_['x0'] + I * 10 / F, m_['z0'] + J * 10 / F, m_['x0'] + (I + n_) * 10 / F, m_['z0'] + (J + n_) * 10 / F); s_ = make(unary_union([gn[i] for i in gt.query(tb)]).intersection(tb).difference(unary_union([big[i] for i in bt.query(tb)])).union(unary_union([pk[i] for i in pt_.query(tb)]).intersection(tb)))
                if s_.is_empty: continue
                area_ += s_.area; cs, hi = cv2.findContours(sub, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE); xy = lambda c_: [(m_['x0'] + (p_[0] + a_ + .5) * 10 / F, m_['z0'] + (p_[1] + b_ + .5) * 10 / F) for p_ in cv2.approxPolyDP(c_, .75, True)[:, 0]]; ps = []
                for i, c_ in enumerate(cs):
                    if hi[0][i][3] >= 0 or cv2.contourArea(c_) < 30: continue
                    h_, k, o_ = [], hi[0][i][2], xy(c_)
                    while k >= 0:
                        if cv2.contourArea(cs[k]) > 25 and len(xy(cs[k])) > 2: h_.append(xy(cs[k]))
                        k = hi[0][k][0]
                    if len(o_) > 2: ps.append(make(Polygon(o_, h_)))
                if ps: out_ += [p for p in polys(make(unary_union(ps).intersection(s_).difference(water))) if p.area > 120]
        seen_pav = make(unary_union(out_ + [box(-2314, -816, -2236, -740)])); print('paved ground seen in open land', round(seen_pav.area / 1e6, 2), 'of', round(area_ / 1e6, 2), 'km2')
        parkingU = make(parkingU.difference(box(2640, -8, 2870, 175)).union(box(2602, 246, 2668, 414)).union(box(2862, 246, 2926, 414)))
    layers = [('farm', base), ('grass', inner_green), ('village', pset(allvil)), ('courtyard', pset(allres)), ('industrial', pset(U('industrial'))), ('urban', pset(allcom)), ('courtyard', pset(themeU)), ('earth', pset(U('construction'))),
              ('grass', pset(closedU)), ('ballast', pset(railU)), ('grass', pset(make(unary_union([parkU, woodU])))), ('walk', seen_pav), ('salt', pset(saltU)),
              ('runway', make(unary_union([apronU, runway]))), ('parking', pset(parkingU)), ('walk', walks), ('plaza', plazaU), ('walk', pav), ('track', trackU), ('pitch', green_p), ('court', court_p),
              ('median', median.difference(water)), ('asphalt', asphalt), ('ballast', railbed)]
    if city: layers.insert(16, ('plaza', box(2690, 215, 2840, 432).union(Polygon([(-1777.6, -100), (-1759, -40), (-1712, -40), (-1712, -100)])).union(Point(-1455, 222).buffer(72)).union(box(-1500, 300, -1330, 385))))
    ground = []
    for tx in range(math.floor(C.x0 / TILE), math.floor(C.x1 / TILE) + 1):
        for tz in range(math.floor(C.z0 / TILE), math.floor(C.z1 / TILE) + 1):
            tb = box(tx * TILE, tz * TILE, (tx + 1) * TILE, (tz + 1) * TILE); L = []
            for name, g in layers:
                if g.is_empty: continue
                vs, ix, nv = [], [], 0
                for p in polys(shapely.clip_by_rect(g, *tb.bounds)):
                    p = make(p.simplify(0.25))
                    for pp in polys(p):
                        if pp.area < 1.5: continue
                        v, i = tri(pp)
                        if len(i) == 0: continue
                        for a in v: vs += [q(a[0] - tx * TILE), q(a[1] - tz * TILE)]
                        ix += [int(k) + nv for k in i]; nv += len(v)
                if ix: L.append([K[name], vs, ix])
            if L: ground.append([tx, tz, L])
    print('ground tiles', len(ground), 'verts', sum(len(l[1]) // 2 for g in ground for l in g[2]))

    # ---------------------------------------------------------------- lane marks and crossings
    nodes = collections.defaultdict(set); npos = {}
    for w in veh:
        if w['h'] not in MAJOR or w['tun'] or w['h'].endswith('_link'): continue
        for p in w['l']: nodes[key(p)].add(w['t'].get('name') or w['id']); npos[key(p)] = (p, max(w['w'], npos.get(key(p), (0, 0))[1]))
    xs = [Point(npos[k][0]).buffer(npos[k][1] * .75 + 7, quad_segs=4) for k, s in nodes.items() if len(s) > 1 and H.get(k, 0) < .3]
    junc = make(unary_union(xs).buffer(12, quad_segs=3).buffer(-12, quad_segs=3)) if xs else Polygon()
    jparts = polys(junc); jt = STRtree(jparts) if jparts else None
    marks, zebra, lamps, signals = [], [], [], []; mark_w = []
    for w, l in maj:
        if len(l) < 2: continue
        ls = LineString([(p[0], p[1]) for p in l]).simplify(.2); near = [jparts[i] for i in jt.query(ls)] if jt else []
        cut = ls.difference(unary_union(near)) if near else ls
        n = max(1, round((w['w'] - 1.5) / 3.6)) if w['one'] else max(2, 2 * round(w['w'] / 7.4))
        for s in lines(cut):
            if s.length > 14: mark_w.append((w, max(p[2] for p in l))); marks.append([q(w['w']), n, int(w['one']) + 2 * w.get('cs', 0) % 16] + [q(v) for c in s.coords for v in c])
        if w['h'].endswith('_link') or w['h'] == 'motorway': continue
        for j in near:
            hit = ls.intersection(j.exterior)
            for pt in ([hit] if hit.geom_type == 'Point' else getattr(hit, 'geoms', [])):
                if pt.geom_type != 'Point': continue
                d = ls.project(pt); a, b = ls.interpolate(max(0, d - 1)), ls.interpolate(min(ls.length, d + 1))
                ang = math.atan2(b.y - a.y, b.x - a.x); zebra.append((pt.x, pt.y, ang, w['w']))
                signals.append((pt.x - math.sin(ang) * (w['w'] / 2 + 1), pt.y + math.cos(ang) * (w['w'] / 2 + 1), ang))
        c = ls.centroid
        if math.hypot(c.x, c.y) < 6500 and w['h'] in ('primary', 'secondary', 'trunk', 'tertiary'):
            d = 14
            while d < ls.length:
                a, b = ls.interpolate(d), ls.interpolate(min(ls.length, d + 1)); LL = max(1e-6, math.dist((a.x, a.y), (b.x, b.y))); nx, nz = -(b.y - a.y) / LL, (b.x - a.x) / LL
                off = w['w'] / 2 + .7; d += 38
                if not w.get('cs', 0) & 2: lamps.append((a.x + nx * off, a.y + nz * off, math.atan2(-nz, -nx)))
    if city:                       # no kerb where the asphalt simply goes on beside the edge line
        at_ = STRtree(atlas.tiled(asphalt, C.ext.buffer(80), 250)); SP, SK = [], []
        for i, m in enumerate(marks):
            for e_, bit in ((1, 4), (-1, 8)):
                if m[2] & (bit | (2 if e_ < 0 else 0)): continue
                L_ = LineString([(m[j] / 10, m[j + 1] / 10) for j in range(3, len(m), 2)]); n_ = max(3, int(L_.length / 12)); h_ = m[0] / 20 + 1.1
                for k in range(n_):
                    a, b = L_.interpolate((k + .4) / n_, True), L_.interpolate((k + .6) / n_, True); d = math.dist((a.x, a.y), (b.x, b.y)) or 1; SP.append(((a.x + b.x) / 2 - (b.y - a.y) / d * h_ * e_, (a.y + b.y) / 2 + (b.x - a.x) / d * h_ * e_)); SK.append((i, bit))
        if SP:
            hit = np.zeros(len(SP), bool); hit[at_.query(shapely.points(SP), predicate='intersects')[0]] = True; cnt_ = collections.defaultdict(list)
            for k, h in zip(SK, hit): cnt_[k].append(h)
            for (i, bit), v in cnt_.items():
                if np.mean(v) > .55: marks[i][2] |= bit
    if city:                       # where a slip road or a side road runs into the main carriageway its own lines stop
        rank = lambda w: (w['h'].endswith('_link'), w['t'].get('name', '').endswith('辅路'), -w['w']); big = [(LineString([(p[0], p[1]) for p in l]), w) for w, l in maj if len(l) > 1 and max(p[2] for p in l) < .6]; bt_ = STRtree([b[0] for b in big]); kept = []; cut_ = 0
        for m, (w, hm) in zip(marks, mark_w):
            L_ = LineString([(m[j] / 10, m[j + 1] / 10) for j in range(3, len(m), 2)]); near_ = [] if hm > .6 else [big[i] for i in bt_.query(L_.buffer(w['w'] / 2)) if big[i][1] is not w and rank(big[i][1]) < rank(w)]
            if not near_ or not (w['h'].endswith('_link') or w['t'].get('name', '').endswith('辅路')): kept.append(m); continue
            n_ = max(1, int(L_.length / 4)); Q_ = np.array([L_.interpolate(k / n_, True).coords[0] for k in range(n_ + 1)]); M_ = (Q_[1:] + Q_[:-1]) / 2; T_ = Q_[1:] - Q_[:-1]; T_ = T_ / np.maximum(1e-6, np.hypot(T_[:, 0], T_[:, 1]))[:, None]; N_ = np.stack([-T_[:, 1], T_[:, 0]], 1); e_ = w['w'] / 2 - .45
            f_ = np.zeros(n_, int)
            for b, o in near_:
                ins = lambda P_, k: shapely.distance(b, shapely.points(P_)) < o['w'] / 2 + k
                f_ |= np.where(ins(M_, .8), 64, 0) | np.where(ins(M_ + N_ * e_, .35), 16 | 4, 0) | np.where(ins(M_ - N_ * e_, .35), 32 | 8, 0)
            if not f_.any(): kept.append(m); continue
            cut_ += 1; k = 0
            while k < n_:
                j = k
                while j < n_ and f_[j] == f_[k]: j += 1
                if not f_[k] & 64 and (j - k) * L_.length / n_ > 7:
                    s = shapely.ops.substring(L_, k / n_, j / n_, normalized=True); kept.append([m[0], m[1], m[2] | int(f_[k])] + [q(v) for c in s.coords for v in c])
                k = j
        print('lines of side roads cut at the main road', cut_, len(marks), len(kept)); marks = kept
    if city and lamps:             # a lamp that would stand on another street moves back to its kerb or goes; on the line of a railing it may stay
        at2 = STRtree(atlas.tiled(asphalt, C.ext.buffer(80), 250)); rl_ = STRtree([LineString(M) for _, _, M in mrails] or [Point(1e7, 1e7)]); out_ = []; gone = moved = 0
        A_ = np.array(lamps); on_ = lambda P_: np.isin(np.arange(len(P_)), at2.query(shapely.points(P_), predicate='within')[0]); bad = on_(A_[:, :2]) & ~np.isin(np.arange(len(A_)), rl_.query(shapely.points(A_[:, :2]), predicate='dwithin', distance=1.7)[0])
        for back in (1.4, 2.8):
            B_ = A_.copy(); B_[:, 0] -= np.cos(A_[:, 2]) * back; B_[:, 1] -= np.sin(A_[:, 2]) * back; ok_ = bad & ~on_(B_[:, :2]); A_[ok_] = B_[ok_]; bad &= ~ok_; moved += int(ok_.sum())
        print('lamps on the roadway: moved', moved, 'dropped', int(bad.sum())); lamps = [tuple(v) for v in A_[~bad]]
    if city:                       # what build_street.py needs to know about the cross-sections
        gap_ = unary_union([make(junc.buffer(1.5)) if not junc.is_empty else junc] + [Point(z_[0], z_[1]).buffer(max(4.2, z_[3] / 2 + 3), quad_segs=2) for z_ in zebra]); shapely.prepare(gap_); R_ = []; mid = []      # rails stop at junctions and crossings
        for kd_, w, M in mrails:
            for s in lines(LineString(M).simplify(.25).difference(gap_)):
                if s.length < 9: continue
                R_.append([kd_] + [q(v) for c in s.coords for v in c])
                if kd_ != 5: mid.append([q(v) for c in s.coords for v in c])
        ring_ = lambda g: [[[q(v) for c in r.coords for v in c] for r in [p.exterior] + list(p.interiors)] for p in polys(g)]
        json.dump({'ways': {str(w['id']): [q(w['w']), w['cs'], [q(v) for p in w['l2'] for v in p] if 'l2' in w else None] for w in veh if w.get('cs') or w.get('w0', w['w']) != w['w']}, 'rails': R_, 'zebra': [[q(z_[0]), q(z_[1]), q(z_[3])] for z_ in zebra], 'fill': ring_(cs_fill), 'median': ring_(median)}, open(os.path.join(raw, 'carriage.json'), 'w'), separators=(',', ':'))
        print('rails', len(R_))
    # ---------------------------------------------------------------- car paths: join consecutive ways of one street
    segs = [w for w in veh if w['h'] in MAJOR and not w['tun'] and not w['h'].endswith('_link')]
    start = collections.defaultdict(list)
    for w in segs: start[(w['t'].get('name', ''), w['h'], w['one'], key(w['l'][0]))].append(w)
    used, paths = set(), []
    ends = {(w['t'].get('name', ''), w['h'], w['one'], key(w['l'][-1])) for w in segs}
    for first in sorted(segs, key=lambda w: (w['t'].get('name', ''), w['h'], w['one'], key(w['l'][0])) in ends):
        if first['id'] in used: continue
        chain, w, wid = [], first, []
        while w and w['id'] not in used:
            used.add(w['id']); l_ = w.get('l2') or w['l']; wid += [(w['w'], w.get('cs', 0), LineString(l_).length)]
            if len(l_) > 1 and (w.get('l2') or wid[:-1] and wid[-2][1]):      # ease over from one cross-section to the next
                g_ = LineString(l_); c_ = min(6, g_.length / 4); l_ = [(p.x, p.y) for p in [g_.interpolate(c_)]] + [p for p in l_ if c_ < g_.project(Point(p[:2])) < g_.length - c_] + [(p.x, p.y) for p in [g_.interpolate(g_.length - c_)]]
            chain += l_ if not chain or l_[0] != chain[-1] else l_[1:]
            nx_ = [n for n in start.get((w['t'].get('name', ''), w['h'], w['one'], key(w['l'][-1])), []) if n['id'] not in used]; w = nx_[0] if nx_ else None
        ls = LineString(chain)
        if ls.length < 120 or not C.ext.intersects(ls): continue
        d = densify(chain, 40) if any(H.get(key(p), 0) for p in chain) else [(p[0], p[1], 0) for p in LineString(chain).simplify(.4).coords]
        tot_ = sum(x_[2] for x_ in wid); wid.sort(); cu_, mw_ = 0, wid[0][0]
        for x_ in wid:
            mw_ = x_[0]; cu_ += x_[2]
            if cu_ > .4 * tot_: break
        paths.append([first['t'].get('name', ''), first['h'], int(first['one']) + (4 if sum(x_[2] for x_ in wid if x_[1] & 2) > .5 * tot_ else 0), q(mw_)] + [v for p in d for v in (q(p[0]), q(p[1]), q(p[2]))])
    print('marks', len(marks), 'zebra', len(zebra), 'lamps', len(lamps), 'paths', len(paths))

    # raised decks
    decks = [[q(w['w']), int(w['h'] in ('motorway', 'trunk'))] + [v for p in l for v in (q(p[0]), q(p[1]), q(p[2]))] for w, l in raised if len(l) > 1]
    # flat bridges over water: only the part above the water gets rails and piers
    rb = []
    for w in ways:
        if w['tun'] or w['h'] in ('service',) and not w['br']: continue
        if any(H.get(key(p), 0) > 1 for p in w['l']): continue
        ls = LineString(w.get('l2', w['l']))
        if not pw.intersects(ls): continue
        for s in lines(ls.intersection(water_near)):
            if s.length > 6: rb.append([q(w['w'] + (2 * w['sw'] if w['h'] in ROAD_W and not w.get('cs') else 0)), int(w['h'] in MAJOR), int(w['one']) + 2 * w.get('cs', 0) % 16] + [q(v) for c in s.coords for v in c])
    rp = []
    for nm in ('胶济线', '胶济客专线'):
        m = linemerge(MultiLineString([r['l'] for r in rails if r['t'].get('name') == nm]))
        for l in sorted(lines(m), key=lambda l: -l.length)[:2]:
            l = l.intersection(C.ext.buffer(1500))
            for k in lines(l):
                if k.length > 3000: rp.append([nm] + [q(v) for c in k.simplify(.3).coords for v in c])
    river = []
    for e in A:
        if e['type'] == 'way' and e['tags'].get('waterway') == 'river' and e['tags'].get('name') == '白浪河':
            l = LineString(C.line(e['geometry'])).intersection(box(-2600, -4200, -1000, 900) if city else C.ext)
            river += [[q(v) for c in k.coords for v in c] for k in lines(l) if k.length > 400]
    railo = [[int(r['t'].get('usage') == 'main' or '胶济' in r['t'].get('name', '')), r['t'].get('name', '')] + [q(v) for p in LineString(r['l']).simplify(.15).coords for v in p] for r in rails]
    # ponds and small lakes stand almost level with their banks; rivers run two and a half metres down between walls
    flow = unary_union([l_ for l_, _ in wlines]) if wlines else Polygon(); deep = box(2330, -950, 2830, -640) if city else Polygon()
    lake_ = make(unary_union([r_[0] for r_ in area['water'] if r_[3] == 13194408])) if city else Polygon()      # the lake of the People's Park
    def pond(p): return int(city and p.intersection(lake_).area > .5 * p.area or city and p.area < 60000 and p.area / p.length ** 2 > .014 and p.intersection(flow).length < 25 and not p.intersects(deep))
    banks = []; wtiles = []; kp = 0
    for p in polys(water):
        f_ = pond(p); kp += f_
        slope = 50 if p.buffer(-7).area > .25 * p.area else 25 if p.buffer(-3.5).area > .25 * p.area else 12
        for rg in [p.exterior] + list(p.interiors): banks.append((['pond'] if f_ else ['bank', slope]) + [q(v) for c in rg.coords for v in c])
        v, i = tri(p); wtiles.append([[q(k) for a in v for k in a], [int(k) for k in i], f_])
    print('ponds', kp, 'of', len(wtiles), 'waters')
    power = [[q(v) for p in C.line(e['geometry']) for v in p] for e in X if e['type'] == 'way' and e['tags'].get('power') == 'line']
    towers = [C.pt(e['lat'], e['lon']) for e in X if e['type'] == 'node' and e['tags'].get('power') == 'tower']
    cooling = []
    for e in X:
        if e['type'] == 'way' and e['tags'].get('man_made') == 'cooling_tower':
            p = Polygon(C.line(e['geometry'])); cooling.append([q(p.centroid.x), q(p.centroid.y), q(math.sqrt(p.area / math.pi))])
    # greenhouses, the signature of Shandong farmland
    green = []
    if city:
        urbanish = make(unary_union([known, minor_env, core_env, roads_all]).buffer(30, quad_segs=1)); fields = [p for p in polys(C.ext.difference(urbanish)) if p.area > 30000]
        for n, p in enumerate(fields):
            if h01('gh', n) > .55: continue
            for pp in polys(p.buffer(-20)):
                x0, z0, x1, z1 = pp.bounds; pr = prep(pp); zz = z0 + 10
                while zz < z1:
                    xx = x0 + 40
                    while xx < x1:
                        if math.sin(xx * .0041 + n) * math.cos(zz * .0052 + n * 2) > .25 and pr.contains(box(xx - 38, zz - 6, xx + 38, zz + 6)): green.append((xx, zz))
                        xx += 84
                    zz += 21
        rng.shuffle(green); green = green[:1500]
    # parked cars, aligned with the bays the ground shader draws (2.6 m along x, two rows every 16 m along z)
    nc = 0; cars = []; near_b = STRtree(bpolys) if bpolys else None; green = [g for g in green if not len(near_b.query(box(g[0] - 40, g[1] - 8, g[0] + 40, g[1] + 8))) and (not photo or 118 < photo.raw(*g).mean() and np.ptp(photo.raw(*g).astype(int)) < 34)] if near_b else green          # only where the photograph shows pale plastic
    for p, *_ in area['parking']:
        blocked = [make(asphalt.intersection(box(*p.bounds)))] + ([bpolys[i].buffer(2) for i in near_b.query(p)] if near_b else [])
        for pp in polys(make(p.difference(make(unary_union(blocked))).buffer(-.4))):
            pr = prep(pp); x0, z0, x1, z1 = pp.bounds; k = 0
            for i in range(math.floor(x0 / 2.6), math.ceil(x1 / 2.6)):
                for j in range(math.floor(z0 / 16), math.ceil(z1 / 16)):
                    for oz in (6.6, 12.8):
                        x, z = (i + .5) * 2.6, j * 16 + oz
                        if rng.random() < .58 and k < 260 and pr.contains(box(x - 1, z - 2.4, x + 1, z + 2.4)): cars.append(['car', q(x), q(z), 1 if rng.random() < .5 else 0]); k += 1; nc += 1
    print('parked cars', nc)

    # courts/pitches with field lines
    pit = []
    for p, t in marked:
        o = obb(p)
        if t.get('oval'): x, z, a, l, r = t['oval']; pit.append([q(x), q(z), q(2 * l + .56 * r), q(1.86 * r), round(a, 3), 0]); continue
        if o and p.area > 200: pit.append([q(o[0]), q(o[1]), q(o[2]), q(o[3]), round(o[4], 3), 1 if t.get('sport') in ('basketball', 'tennis', 'volleyball', 'badminton') else 0])

    # ---------------------------------------------------------------- write: one record per line
    STY = ['walkup', 'tower', 'office', 'glass', 'retail', 'shed', 'school', 'village', 'historic', 'plain', 'site', 'villa']
    def dump(name, recs):
        fn = os.path.join(out, name); 
        with open(fn, 'w') as f: f.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in recs) + '\n]\n')
        print('  wrote', name, len(recs), 'records', os.path.getsize(fn) // 1024, 'KB')
    pre = 'city' if city else 'binhai'
    dump(pre + '-ground.json', ground)
    dump(pre + '-buildings.json', [[STY.index(s), q(h), 1 if src == 'd' else 0, nm, [[q(v) for c in r for v in c] for r in ring]] + ([photo.roof(Polygon(ring[0]))] if photo else []) for s, h, src, nm, ring, i in blds])
    dump(pre + '-infill.json', [[STY.index(s), q(x), q(z), q(w), q(d), round(a, 3), q(h)] for s, x, z, w, d, a, h in infill])
    dump(pre + '-atlas.json', [[STY.index(s), q(x), q(z), q(w), q(d), round(a, 3), q(h), c, *walls.get(k_((x, z)), ())] for s, x, z, w, d, a, h, c in aboxes] + [[STY.index(s), q(h), 2, '', [[q(v) for k in orient(list(r.coords)[:-1], r is g.exterior) for v in k] for r in [g.exterior] + [i for i in g.interiors if Polygon(i).area > 25]], c, *walls.get(k_(g.exterior.coords[0]), ())] for s, h, g, c in aouts])
    tt = collections.defaultdict(list)
    for x, z, k in trees: tt[(math.floor(x / 500), math.floor(z / 500))].append((x, z, k))
    dump(pre + '-trees.json', [[a, b] + [v for x, z, k in L for v in (round(x - a * 500), round(z - b * 500), k)] for (a, b), L in sorted(tt.items())])
    net = [['ext', q(C.x0), q(C.z0), q(C.x1), q(C.z1)]]
    net += [['mark', *m] for m in marks] + ([['mid', *m] for m in mid] if city else []) + [['zebra', q(x), q(z), round(a, 3), q(w)] for x, z, a, w in zebra] + [['lamp', q(x), q(z), round(a, 2)] for x, z, a in lamps]
    net += [['signal', q(x), q(z), round(a, 2)] for x, z, a in signals] + [['path', *p] for p in paths] + [['deck', *d] for d in decks] + [['rbridge', *r] for r in rb] + [['fbridge', b['name'], [q(v) for p in b['l'] for v in p], [q(s) for s in b['piers']], [[q(v) for p in s for v in p] for s in b['stairs']]] for b in foot_br] + [['rail', *r] for r in railo] + [['railpath', *r] for r in rp] + [['river', *r] for r in river]
    net += banks + [['water', *w] for w in wtiles] + [['power', *p] for p in power] + [['pylon', q(x), q(z)] for x, z in towers] + [['cooling', *c] for c in cooling]
    net += [['greenhouse', q(x), q(z)] for x, z in green] + [['pitch', *p] for p in pit] + [['oval', q(x), q(z), round(a, 3), q(l), q(r)] for x, z, a, l, r in ovals] + [['crane', q(x), q(z), q(h), round(a, 2)] for x, z, h, a in cranes] + cars
    dump(pre + '-network.json', net)
    if city:
        meta = {'buildingsMapped': len(blds) + len(SKIP), 'buildingsTraced': len(ashapes), 'buildingsInferred': len(infill), 'heightsDocumented': sum(1 for b in blds if b[2] == 'd'), 'trees': len(trees),
                'roadKm': round(sum(LineString(w['l']).intersection(C.ext).length for w in veh) / 1000), 'bridges': sum(1 for w in ways if w['br']), 'parks': len(area['park'])}
        json.dump(meta, open(os.path.join(out, 'meta.json'), 'w')); print(meta)


def orient(r, ccw):
    a = sum(x0 * z1 - x1 * z0 for (x0, z0), (x1, z1) in zip([c[:2] for c in r], [c[:2] for c in r[1:] + r[:1]]))
    return r if (a > 0) == ccw else r[::-1]


if __name__ == '__main__':
    raw, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
    try_ = os.environ.get('TRY')
    build(os.path.join(raw, 'city'), tuple(map(float, try_.split(','))) if try_ else (36.64, 119.02, 36.79, 119.26), (36.7075, 119.125), out, 7, True)
    if try_: sys.exit()
    build(os.path.join(raw, 'binhai'), (37.075, 119.135, 37.145, 119.225), (37.108763, 119.179351), out, 11, False)
    p = os.path.join(out, 'meta.json'); meta = json.load(open(p))      # file sizes drive the loading bar
    meta['bytes'] = {f[:-5]: os.path.getsize(os.path.join(out, f)) for f in sorted(os.listdir(out)) if f.endswith('.json') and f != 'meta.json'}
    json.dump(meta, open(p, 'w'))
