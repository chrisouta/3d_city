"""Used by step 3 (buildings.py): put the two outline sets together.
East Asian buildings (Shi et al. 2024, CC BY 4.0) draws single houses from 0.5 m pictures of 2020-22 but knows no heights; GlobalBuildingAtlas has
heights but runs neighbours together. The first gives the outline, the second the height; where only the first knows a building the height is learned
from size, shape, winter shadow and neighbours. Both are moved onto the map's frame, and what the picture of 2026 shows as open ground is dropped."""
import cv2, pickle, time, collections; from common import *; import shapely; from shapely import STRtree; from shapely.geometry import Polygon, Point
from sklearn.ensemble import RandomForestRegressor
t0 = time.time(); BLD = os.path.join(ROOT, 'data', 'city-buildings.json'); area = lambda r: cv2.contourArea(np.float32(r))

def ras(R, X0, Z0, W, H):
    m = np.zeros((H, W), np.uint8); [cv2.fillPoly(m, [np.round(np.asarray(r) - [X0, Z0]).astype(np.int32)], 1) for r in R]; return m
def shifts(p, q, X0, Z0, near=True, S=1500, r=12):          # how far p must move to sit on q, cell by cell
    o = []; H, W = p.shape
    for j in range(0, H - S + 1, S // 2):
        for i in range(0, W - S + 1, S // 2):
            P, Q = p[j:j + S, i:i + S], q[j:j + S, i:i + S]
            if near: P = P * cv2.dilate(Q, np.ones((31, 31), np.uint8))
            if P.sum() < 6000 or Q.sum() < 6000: continue
            k = np.float32(P - P.mean())[r:-r, r:-r]; m = cv2.matchTemplate(np.float32(Q - Q.mean()), k, cv2.TM_CCOEFF_NORMED); _, v, _, l = cv2.minMaxLoc(m); dx, dz = l[0] - r, l[1] - r
            if v > .4 and max(abs(dx), abs(dz)) < r: o.append((X0 + i + S / 2, Z0 + j + S / 2, dx, dz, v))
    return np.array(o)
def field(z, w=1700):
    med = np.median(z[:, 2:4], 0); k = np.hypot(*(z[:, 2:4] - med).T) < 7; z = z[k]
    def f(x, y): d = np.exp(-((z[:, 0] - x) ** 2 + (z[:, 1] - y) ** 2) / 2 / w ** 2) * (z[:, 4] - .3) ** 2; return ((d[:, None] * z[:, 2:4]).sum(0) + med * .01) / (d.sum() + .01)
    print('  shift', med, 'cells', len(z)); return f

def run(n):
    S = Scene(n); A = [(h or 0, o) for _, h, v, o in atlas(n)]; E = pickle.load(open(os.path.join(WORK, 'east_asia.pkl'), 'rb'))[n]
    if n == 'binhai': a, b = (np.array(ORG['binhai']) - ORG['city']); E = [[r - [b * 111319.5 * math.cos(math.radians(ORG['city'][0])), -a * 110977] for r in q] for q in E]; k_ = math.cos(math.radians(ORG['binhai'][0])) / math.cos(math.radians(ORG['city'][0])); E = [[r * [k_, 1] for r in q] for q in E]
    X0, Z0, X1, Z1 = (-9400, -9200, 12100, 7600) if n == 'city' else (-4400, -4400, 4600, 4200); W, H = X1 - X0, Z1 - Z0; inside = lambda r: X0 < r[:, 0].mean() < X1 and Z0 < r[:, 1].mean() < Z1; E = [q for q in E if inside(q[0]) and area(q[0]) > 18]; A = [q for q in A if inside(q[1][0])]
    e, a = ras([q[0] for q in E], X0, Z0, W, H), ras([q[1][0] for q in A], X0, Z0, W, H)
    if n == 'city': O = [np.array(b[4][0]).reshape(-1, 2) / 10 for b in json.load(open(BLD))]; o = ras(O, X0, Z0, W, H); fe = field(shifts(e, o, X0, Z0))
    else: fe = lambda x, y: np.zeros(2)
    fa_ = field(shifts(e, a, X0, Z0, False)); fa = lambda x, y: fe(x, y) - fa_(x, y)
    mv = lambda q, f: (lambda d: [r + d for r in q])(f(*q[0].mean(0)))
    def P(q): g = Polygon(q[0], [r for r in q[1:] if len(r) > 3 and area(r) > 30]).buffer(0); return max(g.geoms, key=lambda k: k.area) if g.geom_type != 'Polygon' else g
    GE = [P(mv(q, fe)) for q in E]; GA = [P(mv(q[1], fa)) for q in A]; HA = np.array([q[0] for q in A]); keep = [g.area > 18 for g in GE]; GE = [g for g, k in zip(GE, keep) if k]; ta = STRtree(GA); te = STRtree(GE); print(n, 'outlines', len(GE), 'atlas', len(GA), round(time.time() - t0), 's')
    h = np.full(len(GE), np.nan); i, j = ta.query(GE, predicate='intersects'); ov = shapely.area(shapely.intersection(np.array(GE)[i], np.array(GA)[j])); arE = shapely.area(np.array(GE)); arA = shapely.area(np.array(GA)); num = np.zeros(len(GE)); den = np.zeros(len(GE)); np.add.at(num, i, ov * HA[j]); np.add.at(den, i, ov); k = den > .3 * arE; h[k] = num[k] / den[k]
    iou = np.zeros(len(GE)); np.maximum.at(iou, i, ov / (arE[i] + arA[j] - ov)); same = k & (iou > .42)          # both sets drew the same building: only then is its height its own
    ca = np.zeros(len(GA)); np.add.at(ca, j, ov); left = np.where(ca < .22 * arA)[0]; print('  height known', k.sum(), 'only in the atlas', len(left))
    s2 = Raster('s2_city_2026-05-05.npz' if n == 'city' else 's2_binhai_2026-05-30.npz', S); C = np.array([[g.centroid.x, g.centroid.y] for g in GE]); mr = [cv2.minAreaRect(np.asarray(g.exterior.coords, np.float32)) for g in GE]; lo, hi = np.array([sorted(m[1]) for m in mr]).T
    # learn the unknown heights
    if n == 'city':
        nw = Raster('win_nir.npz', S) if os.path.exists(os.path.join(WORK, 'win_nir.npz')) else None; el, az = math.radians(29.552), math.radians(159.407); sx, sz = -math.sin(az), math.cos(az); F = [arE, lo, hi, arE / np.maximum(1, lo * hi), C[:, 0], C[:, 1]]
        if nw is not None:
            for d in (0, 8, 14, 20, 28, 38, 50, 65): F.append(nw.at(C[:, 0] + sx * (lo / 2 + d), C[:, 1] + sz * (lo / 2 + d)).astype(float))
        rgb = s2.at(C[:, 0], C[:, 1]).astype(float); F += [rgb[:, 0], rgb[:, 1], rgb[:, 2]]
        kn = np.where(same)[0]; T = STRtree([Point(*c) for c in C[kn]])
        for R_ in (60, 160):
            m1, m2 = np.full(len(GE), 5.), np.full(len(GE), 5.); q, w = T.query([Point(*c).buffer(R_) for c in C]); w = kn[w]; ok = q != w; q, w = q[ok], w[ok]; order = np.argsort(q, kind='stable'); q, w = q[order], w[order]; st = np.searchsorted(q, np.arange(len(GE))); en = np.searchsorted(q, np.arange(len(GE)), 'right')
            for u in range(len(GE)):
                if en[u] > st[u]: v = w[st[u]:en[u]]; m1[u] = np.average(h[v], weights=np.sqrt(arE[v])); sm = np.abs(np.log(arE[v] / arE[u])) < .5; m2[u] = np.median(h[v[sm]]) if sm.any() else m1[u]
            F += [m1, m2]
        F = np.stack(F, 1); rf = RandomForestRegressor(160, min_samples_leaf=4, max_features=.4, n_jobs=16, oob_score=True, random_state=1).fit(F[same], h[same]); p = rf.oob_prediction_; print('  same building in both', same.sum(), 'learned heights: r2 %.2f, median error %.1f m' % (rf.oob_score_, np.median(np.abs(p - h[same])))); q = rf.predict(F); h[~k] = q[~k]; u = k & ~same & (arE < 420); h[u] = np.minimum(h[u], q[u])
    else: h[~k] = np.where(arE[~k] < 200, 3.2, 5)
    # garages, sheds and shop rows between the blocks: low unless both sets agree
    cap = np.full(len(GE), 200.); cap[(arE < 170) & ~same] = 5.4; cap[(lo < 7.6) & (~same | (arE < 140))] = 5.4; cap[(arE < 110) & ~same] = 3.6; cap[arE < 60] = 3.2; print('  capped', (h > cap + 1).sum()); h = np.minimum(h, cap)
    # slivers cut off a bigger building by a shadow or a roof step
    a, b = te.query(shapely.buffer(np.array(GE), 1.2), predicate='intersects'); m = (a != b) & (arE[a] < 160) & (arE[b] > 260) & (h[b] > 7); drop = np.zeros(len(GE), bool); drop[a[m]] = True; print('  slivers', drop.sum()); q = ~drop; GE = [g for g, v in zip(GE, q) if v]; h, k = h[q], k[q]
    la = arA[left]; keep = la > 45; left = left[keep]; hl = np.where((la[keep] < 170), np.minimum(HA[left], 5.4), HA[left])
    return S, GE, h, k, [GA[u] for u in left], hl, s2
