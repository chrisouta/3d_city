"""Step 2. Cut Weifang out of GlobalBuildingAtlas (Zhu et al. 2025, CC BY-NC 4.0) -> raw/sat/outlines.jsonl and heights.json.
The outline and height files for this 5 by 5 degree tile hold 10.5 and 1.5 GB, so only the byte ranges with the city are read.
The ranges fit the files as of December 2026. To find them again, read a short piece every few megabytes: outlines are sorted by place,
heights by id."""
import re, time, urllib.request, urllib.error, threading, concurrent.futures as cf
from common import *
BASE = 'https://huggingface.co/datasets/zhu-xlab/GBA.LoD1/resolve/main/'; POLY, LOD1 = 'Polygon/asiaeast/e115_n40_e120_n35.geojson', 'LoD1/asiaeast/e115_n40_e120_n35.json'
RANGES = [(2884e6, 2915e6), (4070e6, 4090e6), (1584e6, 1602e6)]; UA = {'User-Agent': 'curl/8'}; lock, loc = threading.Lock(), {}
DIG = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'

def cdn(f):                          # the download link behind the redirect stays valid for a while
    with lock:
        if time.time() - loc.get(f, (0, 0))[1] > 600:
            class No(urllib.request.HTTPRedirectHandler):
                def redirect_request(s, *a): return None
            try: urllib.request.build_opener(No).open(urllib.request.Request(BASE + f, headers=UA), timeout=30)
            except urllib.error.HTTPError as e: loc[f] = (e.headers['Location'], time.time())
        return loc[f][0]
def get(f, a, n):
    for k in range(6):
        try: return urllib.request.urlopen(urllib.request.Request(cdn(f), headers={**UA, 'Range': f'bytes={a}-{a + n - 1}'}), timeout=60).read()
        except OSError: time.sleep(1 + k)
    raise OSError(f'{f} at {a}')
def span(f, a, b, C=750_000):
    with cf.ThreadPoolExecutor(10) as ex: return b''.join(ex.map(lambda x: get(f, x, min(C, b - x)), range(a, b, C)))
def num(i):
    n = 0
    for c in i: n = n * 62 + DIG.index(c)
    return n

if __name__ == '__main__':
    M = lambda la, lo: (lo * 111319.49079327358, math.log(math.tan(math.pi / 4 + math.radians(la) / 2)) * 6378137); box = {'city': (*M(36.635, 119.013), *M(36.795, 119.267)), 'binhai': (*M(37.07, 119.128), *M(37.15, 119.232))}; ids = set()
    with open(os.path.join(WORK, 'outlines.jsonl'), 'w') as out:
        for a, b in RANGES:
            for l in span(POLY, int(a), int(b)).split(b'\n')[1:-1]:
                m = re.search(rb'"source": "ours2", "id": "(\w+)".*?(-?\d+\.\d+), (-?\d+\.\d+)', l)
                if not m: continue
                for n, q in box.items():
                    if q[0] <= float(m[2]) <= q[2] and q[1] <= float(m[3]) <= q[3]: out.write(n + '\t' + l.decode().rstrip(', \r') + '\n'); ids.add(m[1].decode())
    print(len(ids), 'outlines'); size = 1_549_000_000; W = sorted(map(num, ids)); groups = [[W[0], W[0]]]
    for x in W[1:]:
        if x - groups[-1][1] > 200000: groups.append([x, x])
        else: groups[-1][1] = x
    def sample(a): m = re.search(rb'"ours2(\w+?)CHN"', get(LOD1, a, 400)); return a, num(m[1].decode()) if m else None
    with cf.ThreadPoolExecutor(16) as ex: S = [s for s in ex.map(sample, range(0, size, size // 520)) if s[1] is not None]
    H = {}
    for a, b in groups:
        for m in re.finditer(rb'"ours2(\w+?)CHN": \{"height": ([-\d.eE]+), "var": ([-\d.eE]+)\}', span(LOD1, max([o for o, x in S if x <= a] or [0]), min([o for o, x in S if x >= b] or [size]) + 3000)):
            if m[1].decode() in ids: H[m[1].decode()] = [round(float(m[2]), 2), round(float(m[3]), 2)]
    json.dump(H, open(os.path.join(WORK, 'heights.json'), 'w')); print(len(H), 'heights')
