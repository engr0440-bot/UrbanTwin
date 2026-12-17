#!/usr/bin/env python3
"""UrbanTwin: summer land-surface temperature and NDVI from Landsat 8/9 (Collection 2 Level-2, Microsoft Planetary Computer).

For each city: up to N clearest scenes of June-August 2025, cloud-masked with QA_PIXEL, resampled onto the city's
local grid (same frame as the OSM extract: x east, z south, metres from the city centre), composited by median.
Output: data/<city>_sat.png (R = LST, G = NDVI, B = valid) and data/sat.json (scales, dates).
"""
import sys, json, math, os, time
import numpy as np
import pystac_client, planetary_computer, rasterio
from rasterio.warp import transform_bounds
from rasterio.windows import from_bounds
from pyproj import Transformer
from PIL import Image

CITIES = {
    'astana': (51.1605, 71.4704), 'almaty': (43.2380, 76.8829), 'shymkent': (42.3155, 69.5869),
    'karaganda': (49.8028, 73.0876), 'aktobe': (50.2797, 57.2072), 'atyrau': (47.1067, 51.9036), 'oskemen': (49.9714, 82.6059)
}
HALF = 18000.0   # metres
CELL = 50.0      # metres
MAXN = 6
OUT = sys.argv[2] if len(sys.argv) > 2 else '../data'


def proj(lat0):
    p = math.radians(lat0)
    kz = 111132.954 - 559.822 * math.cos(2 * p) + 1.175 * math.cos(4 * p)
    kx = 111412.84 * math.cos(p) - 93.5 * math.cos(3 * p)
    return kx, kz


def run(cid):
    lat0, lon0 = CITIES[cid]
    kx, kz = proj(lat0)
    n = int(2 * HALF / CELL)
    xs = -HALF + CELL * (np.arange(n) + 0.5)
    X, Z = np.meshgrid(xs, xs)               # rows = z (south), cols = x (east)
    LON = lon0 + X / kx
    LAT = lat0 - Z / kz
    bb = [float(LON.min()), float(LAT.min()), float(LON.max()), float(LAT.max())]
    cat = pystac_client.Client.open('https://planetarycomputer.microsoft.com/api/stac/v1', modifier=planetary_computer.sign_inplace)
    items = list(cat.search(collections=['landsat-c2-l2'], bbox=bb, datetime='2025-06-01/2025-08-31',
                            query={'eo:cloud_cover': {'lt': 25}, 'platform': {'in': ['landsat-8', 'landsat-9']}}).items())
    items.sort(key=lambda it: it.properties.get('eo:cloud_cover', 100))
    lsts, ndvis, dates = [], [], []
    for it in items:
        if len(lsts) >= MAXN:
            break
        try:
            with rasterio.open(it.assets['qa_pixel'].href) as q:
                crs = q.crs
                tb = transform_bounds('EPSG:4326', crs, *bb)
                w = from_bounds(*tb, q.transform).round_offsets().round_lengths()
                qa = q.read(1, window=w, boundless=True, fill_value=1)
                tr = q.window_transform(w)
            arrs = {}
            for k in ('lwir11', 'red', 'nir08'):
                with rasterio.open(it.assets[k].href) as ds:
                    arrs[k] = ds.read(1, window=w, boundless=True, fill_value=0).astype(np.float32)
        except Exception as e:
            print(cid, 'skip', it.id, e, flush=True)
            continue
        valid = ((qa & 1) == 0) & ((qa & (1 << 1 | 1 << 2 | 1 << 3 | 1 << 4)) == 0) & (((qa >> 6) & 1) | ((qa >> 7) & 1)).astype(bool)
        st = np.where(arrs['lwir11'] > 0, arrs['lwir11'] * 0.00341802 + 149.0 - 273.15, np.nan)
        red = arrs['red'] * 0.0000275 - 0.2
        nir = arrs['nir08'] * 0.0000275 - 0.2
        ndvi = np.where((red + nir) > 0.01, (nir - red) / np.maximum(nir + red, 1e-3), np.nan)
        st[~valid] = np.nan
        ndvi[~valid] = np.nan
        # sample at grid points (bilinear) in the scene CRS
        T = Transformer.from_crs('EPSG:4326', crs, always_xy=True)
        ex, ny = T.transform(LON, LAT)
        inv = ~tr
        col, row = inv * (ex, ny)
        col -= 0.5; row -= 0.5
        c0 = np.floor(col).astype(int); r0 = np.floor(row).astype(int)
        fc = col - c0; fr = row - r0
        H, W = st.shape
        ok = (c0 >= 0) & (r0 >= 0) & (c0 < W - 1) & (r0 < H - 1)
        c0c = np.clip(c0, 0, W - 2); r0c = np.clip(r0, 0, H - 2)
        def bil(a):
            v00 = a[r0c, c0c]; v01 = a[r0c, c0c + 1]; v10 = a[r0c + 1, c0c]; v11 = a[r0c + 1, c0c + 1]
            out = v00 * (1 - fc) * (1 - fr) + v01 * fc * (1 - fr) + v10 * (1 - fc) * fr + v11 * fc * fr
            out[~ok] = np.nan
            return out
        L = bil(st); N = bil(ndvi)
        frac = np.isfinite(L).mean()
        if frac < 0.25:
            print(cid, 'too cloudy in box', it.id, round(frac, 2), flush=True)
            continue
        # composite on anomalies so different dates line up
        med = np.nanmedian(L)
        lsts.append(L - med); ndvis.append(N); dates.append((str(it.datetime.date()), float(med)))
        print(cid, 'scene', it.id, 'valid', round(frac, 2), 'median', round(float(med), 1), flush=True)
    if not lsts:
        print(cid, 'NO SCENES'); return None
    base = float(np.mean([d[1] for d in dates]))
    LST = np.nanmedian(np.stack(lsts), axis=0) + base
    NDV = np.nanmedian(np.stack(ndvis), axis=0)
    valid = np.isfinite(LST)
    lo, hi = np.nanpercentile(LST, 0.5), np.nanpercentile(LST, 99.5)
    R = np.where(valid, 1 + np.clip((LST - lo) / (hi - lo), 0, 1) * 254, 0).astype(np.uint8)
    G = np.where(np.isfinite(NDV), 1 + np.clip((NDV + 0.2) / 1.1, 0, 1) * 254, 0).astype(np.uint8)
    B = np.where(valid, 255, 0).astype(np.uint8)
    img = np.dstack([R, G, B])
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray(img, 'RGB').save(os.path.join(OUT, f'{cid}_sat.png'))
    meta = {'lat': lat0, 'lon': lon0, 'half': HALF, 'cell': CELL, 'n': n, 'lst': [round(float(lo), 2), round(float(hi), 2)], 'ndvi': [-0.2, 0.9],
            'dates': [d[0] for d in dates], 'scene_medians': [round(d[1], 1) for d in dates], 'mean': round(float(np.nanmean(LST)), 2), 'valid': round(float(valid.mean()), 3)}
    print(cid, 'done', meta, flush=True)
    return meta


if __name__ == '__main__':
    ids = sys.argv[1].split(',') if len(sys.argv) > 1 and sys.argv[1] != 'all' else list(CITIES)
    path = os.path.join(OUT, 'sat.json')
    allm = json.load(open(path)) if os.path.exists(path) else {}
    for cid in ids:
        t = time.time()
        m = run(cid)
        if m:
            allm[cid] = m
            json.dump(allm, open(path, 'w'), ensure_ascii=False, indent=1)
        print(cid, 'time', round(time.time() - t, 1), 's', flush=True)
