"""Step 2b: building outlines of East Asia (Shi et al. 2024, "The Last Puzzle of Global Building Footprints", CC BY 4.0,
https://doi.org/10.5281/zenodo.8174931). Reads only the Weifang part (about 480 MB) out of the large archive, checks it, and cuts out
the two model areas as rings in world metres of the city: raw/sat/east_asia.pkl. Needs numpy and pyproj."""
import io, math, os, pickle, struct, sys, time, urllib.request, zipfile, zlib, concurrent.futures as cf
import numpy as np
from common import WORK, ORG, tf
U = 'https://zenodo.org/api/records/8174931/files/East_Asian_buildings.zip/content'; D = os.path.join(WORK, 'Weifang')


def part(a, b):
    for k in range(6):
        try:
            d = urllib.request.urlopen(urllib.request.Request(U, headers={'User-Agent': 'generic-research-client', 'Range': 'bytes=%d-%d' % (a, b - 1)}), timeout=60).read()
            if len(d) == b - a: return d
        except Exception: time.sleep(2 + 2 * k)
    sys.exit('download failed at byte %d' % a)


class Remote(io.RawIOBase):      # lets zipfile read the archive's directory without fetching the archive
    def __init__(s): q = urllib.request.urlopen(urllib.request.Request(U, headers={'User-Agent': 'generic-research-client', 'Range': 'bytes=0-0'}), timeout=40); s.n = int(q.headers['Content-Range'].split('/')[1]); s.p = 0
    def seekable(s): return True
    def readable(s): return True
    def tell(s): return s.p
    def seek(s, o, w=0): s.p = (0, s.p, s.n)[w] + o; return s.p
    def read(s, n=-1): n = min(s.n - s.p, n if n >= 0 else s.n); d = part(s.p, s.p + n) if n > 0 else b''; s.p += len(d); return d


if not all(os.path.exists(D + e) for e in ('.shx', '.prj', '.shp')):
    z = zipfile.ZipFile(Remote())
    for e in ('.shx', '.prj', '.shp'):
        i = z.getinfo('China/Shandong/Weifang' + e); h = part(i.header_offset, i.header_offset + 30); a = i.header_offset + 30 + sum(struct.unpack('<HH', h[26:30])); S = 8 << 20
        with cf.ThreadPoolExecutor(4) as X: raw = b''.join(X.map(lambda s: part(s, min(a + i.compress_size, s + S)), range(a, a + i.compress_size, S)))
        d = zlib.decompress(raw, -15) if i.compress_type == 8 else raw; assert len(d) == i.file_size and zlib.crc32(d) == i.CRC; open(D + e, 'wb').write(d); print(e, len(d), flush=True)

shx = np.frombuffer(open(D + '.shx', 'rb').read()[100:], '>i4').reshape(-1, 2); f = open(D + '.shp', 'rb').read(); o = shx[:, 0].astype(np.int64) * 2 + 8; a = np.frombuffer(f, np.uint8); bb = np.empty((len(o), 4))
for i in range(0, len(o), 400000): k = o[i:i + 400000]; bb[i:i + 400000] = np.frombuffer(a[k[:, None] + np.arange(4, 36)].tobytes(), '<f8').reshape(-1, 4)
la, lo = ORG['city']; T = tf(open(D + '.prj').read(), 'EPSG:4326'); kx = 111319.5 * math.cos(math.radians(la))
def world(x, y): u, v = T.transform(x, y); return (u - lo) * kx, -(v - la) * 110977.0
X, Z = world((bb[:, 0] + bb[:, 2]) / 2, (bb[:, 1] + bb[:, 3]) / 2); out = {}
for n, (x0, z0, x1, z1) in dict(city=(-9400, -9200, 12100, 7600), binhai=(-20000, -60000, 20000, -30000)).items():
    R = []
    for i in np.where((X > x0) & (X < x1) & (Z > z0) & (Z < z1))[0]:
        q = o[i]; m, t = struct.unpack('<ii', f[q + 36:q + 44]); s = [*struct.unpack('<%di' % m, f[q + 44:q + 44 + 4 * m]), t]; p = np.frombuffer(f[q + 44 + 4 * m:q + 44 + 4 * m + 16 * t], '<f8').reshape(-1, 2); P = np.c_[world(p[:, 0], p[:, 1])]; R.append([np.round(P[s[k]:s[k + 1]], 1) for k in range(m)])
    out[n] = R; print(n, len(R), 'outlines', flush=True)
pickle.dump(out, open(os.path.join(WORK, 'east_asia.pkl'), 'wb'))
