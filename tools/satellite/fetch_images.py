"""Step 1. Download cut-outs of open satellite data into raw/sat: Sentinel-2 pictures (Copernicus, through Earth Search on AWS)
and the canopy height map (Meta and World Resources Institute, CC BY 4.0). The canopy tile is about 180 MB."""
import numpy as np, rasterio, urllib.request, time, concurrent.futures as cf
from rasterio.windows import from_bounds
from rasterio.warp import transform_bounds
from common import *
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', AWS_NO_SIGN_REQUEST='YES', GDAL_HTTP_MAX_RETRY='6', GDAL_HTTP_RETRY_DELAY='2', CPL_VSIL_CURL_CHUNK_SIZE='1000000')
BOX = {'city': (119.013, 36.635, 119.267, 36.795), 'binhai': (119.128, 37.07, 119.232, 37.15)}
UA = {'User-Agent': 'curl/8'}

def cut(url, name, out, idx=1):
    fn = os.path.join(WORK, out)
    if os.path.exists(fn): return
    with rasterio.open(url) as s:
        w = from_bounds(*transform_bounds('EPSG:4326', s.crs, *BOX[name], densify_pts=21), s.transform).round_offsets().round_lengths()
        a = s.read(idx, window=w, boundless=True, fill_value=0); np.savez_compressed(fn, a=a, t=np.array(s.window_transform(w))[:6], crs=str(s.crs)); print(out, a.shape, flush=True)

def scene(tile, day, name, jobs):
    d = json.load(urllib.request.urlopen(urllib.request.Request('https://earth-search.aws.element84.com/v1/search', data=json.dumps({'collections': ['sentinel-2-l2a'], 'bbox': BOX[name], 'datetime': f'{day}T00:00:00Z/{day}T23:59:59Z'}).encode(), headers={**UA, 'Content-Type': 'application/json'}), timeout=60))['features']
    f = [x for x in d if tile in x['id']] or d
    for asset, out, idx in jobs: cut('/vsicurl/' + f[0]['assets'][asset]['href'], name, out, idx)

def canopy():
    if all(os.path.exists(os.path.join(WORK, f'chm_{n}.npz')) for n in BOX): return
    tif = os.path.join(WORK, 'canopy.tif'); u = 'https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/132101223.tif'
    if not os.path.exists(tif):
        n = int(urllib.request.urlopen(urllib.request.Request(u, headers=UA, method='HEAD'), timeout=60).headers['Content-Length']); C = 4_000_000
        def get(a):
            for k in range(6):
                try: return urllib.request.urlopen(urllib.request.Request(u, headers={**UA, 'Range': f'bytes={a}-{min(n, a + C) - 1}'}), timeout=60).read()
                except OSError: time.sleep(1 + k)
            raise OSError('canopy tile')
        with cf.ThreadPoolExecutor(8) as ex, open(tif + '.part', 'wb') as f: [f.write(d) for d in ex.map(get, range(0, n, C))]
        os.rename(tif + '.part', tif)
    with rasterio.open(tif) as f:
        for name, b in BOX.items():
            w = from_bounds(*transform_bounds('EPSG:4326', f.crs, *b), f.transform).round_offsets().round_lengths(); a = np.clip(f.read(1, window=w).astype(np.float32), 0, 60)
            np.savez_compressed(os.path.join(WORK, f'chm_{name}.npz'), a=(a * 4).astype(np.uint8), t=np.array(f.window_transform(w))[:6], crs=str(f.crs)); print('canopy', name, a.shape)

if __name__ == '__main__':
    scene('50SPF', '2026-05-05', 'city', [('visual', 's2_city_2026-05-05.npz', (1, 2, 3)), ('nir', 's2nir_city_2026-05-05.npz', 1)])
    scene('50SPF', '2026-01-15', 'city', [('nir', 'win_nir.npz', 1), ('red', 'win_red.npz', 1)])          # low sun, 29.6 degrees: long shadows
    scene('', '2026-05-30', 'binhai', [('visual', 's2_binhai_2026-05-30.npz', (1, 2, 3))])
    canopy()
