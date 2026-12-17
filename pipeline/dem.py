#!/usr/bin/env python3
"""UrbanTwin: terrain heights from AWS Terrain Tiles (Terrarium, zoom 12; sources include SRTM and others).
Output: data/<city>_dem.png (16-bit decimetres above the grid minimum in R,G) and data/dem.json."""
import sys, os, json, math, io, time
import numpy as np, requests
from PIL import Image
from concurrent.futures import ThreadPoolExecutor

CITIES = {
    'astana': (51.1605, 71.4704), 'almaty': (43.2380, 76.8829), 'shymkent': (42.3155, 69.5869),
    'karaganda': (49.8028, 73.0876), 'aktobe': (50.2797, 57.2072), 'atyrau': (47.1067, 51.9036), 'oskemen': (49.9714, 82.6059)
}
HALF, CELL, Z = 30000.0, 60.0, 12
OUT = sys.argv[2] if len(sys.argv) > 2 else '../data'
S = requests.Session()


def proj(lat0):
    p = math.radians(lat0)
    return 111412.84 * math.cos(p) - 93.5 * math.cos(3 * p), 111132.954 - 559.822 * math.cos(2 * p) + 1.175 * math.cos(4 * p)


def tile(x, y):
    for a in range(4):
        try:
            r = S.get(f'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{Z}/{x}/{y}.png', timeout=30)
            if r.status_code == 200:
                im = np.array(Image.open(io.BytesIO(r.content)).convert('RGB')).astype(np.float64)
                return im[..., 0] * 256 + im[..., 1] + im[..., 2] / 256 - 32768
        except Exception:
            time.sleep(1 + a)
    return np.zeros((256, 256))


def run(cid):
    lat0, lon0 = CITIES[cid]
    kx, kz = proj(lat0)
    n = int(2 * HALF / CELL)
    xs = -HALF + CELL * (np.arange(n) + 0.5)
    X, Zg = np.meshgrid(xs, xs)
    LON = lon0 + X / kx
    LAT = lat0 - Zg / kz
    N = 2 ** Z
    px = (LON + 180) / 360 * N * 256
    py = (1 - np.log(np.tan(np.radians(LAT)) + 1 / np.cos(np.radians(LAT))) / math.pi) / 2 * N * 256
    tx0, tx1 = int(px.min() // 256), int(px.max() // 256)
    ty0, ty1 = int(py.min() // 256), int(py.max() // 256)
    coords = [(x, y) for y in range(ty0, ty1 + 1) for x in range(tx0, tx1 + 1)]
    with ThreadPoolExecutor(8) as ex:
        tiles = list(ex.map(lambda c: tile(*c), coords))
    W, H = (tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256
    mos = np.zeros((H, W))
    for (x, y), t in zip(coords, tiles):
        mos[(y - ty0) * 256:(y - ty0 + 1) * 256, (x - tx0) * 256:(x - tx0 + 1) * 256] = t
    gx = px - tx0 * 256 - 0.5
    gy = py - ty0 * 256 - 0.5
    x0 = np.clip(np.floor(gx).astype(int), 0, W - 2); y0 = np.clip(np.floor(gy).astype(int), 0, H - 2)
    fx = np.clip(gx - x0, 0, 1); fy = np.clip(gy - y0, 0, 1)
    h = mos[y0, x0] * (1 - fx) * (1 - fy) + mos[y0, x0 + 1] * fx * (1 - fy) + mos[y0 + 1, x0] * (1 - fx) * fy + mos[y0 + 1, x0 + 1] * fx * fy
    hmin = float(np.floor(h.min()))
    v = np.clip(np.round((h - hmin) * 10), 0, 65535).astype(np.uint32)
    img = np.dstack([(v >> 8).astype(np.uint8), (v & 255).astype(np.uint8), np.zeros_like(v, dtype=np.uint8)])
    Image.fromarray(img, 'RGB').save(os.path.join(OUT, f'{cid}_dem.png'))
    c = n // 2
    meta = {'half': HALF, 'cell': CELL, 'n': n, 'min': hmin, 'max': round(float(h.max()), 1), 'center': round(float(h[c, c]), 1), 'tiles': len(coords)}
    print(cid, meta, flush=True)
    return meta


if __name__ == '__main__':
    ids = sys.argv[1].split(',') if len(sys.argv) > 1 and sys.argv[1] != 'all' else list(CITIES)
    path = os.path.join(OUT, 'dem.json')
    allm = json.load(open(path)) if os.path.exists(path) else {}
    for cid in ids:
        allm[cid] = run(cid)
        json.dump(allm, open(path, 'w'), indent=1)
