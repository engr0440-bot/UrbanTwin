#!/usr/bin/env python3
"""UrbanTwin: the whole country in two small files, so that a district of any city can be found and compared at once.

data/kz.json      oblasts drawn as a small map, the 20 cities, every district with the figures of its city file
data/places.json  named microdistricts of every city with the figures of a circle of 600 m around each

Reads data/<city>.json (ovt_city.py), ovt/<city>_places.json (ovt_city.py) and ovt/kz_division_area.parquet (ovt_fetch.py).
usage: catalog.py [ovt_dir] [data_dir]
"""
import gzip, json, math, os, sys
import numpy as np
import pyarrow.parquet as pq
import shapely
from shapely import affinity
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cities import CITIES, OBLASTS

KEYS = ['area', 'parks', 'water', 'built', 'far', 'priv', 'ind', 'stops', 'cover', 'roads', 'nb', 'hmean', 'tall', 'lst', 'veg', 'ndvi', 'elev']
PKEYS = ['parks', 'water', 'built', 'priv', 'ind', 'stops', 'cover', 'nb', 'hmean', 'tall', 'lst', 'veg', 'elev']
WIDTH = 1000        # the map of the country is drawn in a box this wide
DETAIL = 6.0        # borders are simplified to about this many kilometres


def albers(lon, lat, p1=44.0, p2=52.0, lon0=67.0, lat0=48.0):
    """equal-area conic projection: kilometres east and south of the middle of the country"""
    r = math.radians
    n = (math.sin(r(p1)) + math.sin(r(p2))) / 2
    c = math.cos(r(p1)) ** 2 + 2 * n * math.sin(r(p1))
    rho = np.sqrt(c - 2 * n * np.sin(np.radians(lat))) / n
    rho0 = math.sqrt(c - 2 * n * math.sin(r(lat0))) / n
    th = n * np.radians(np.asarray(lon) - lon0)
    return 6371.0 * rho * np.sin(th), -6371.0 * (rho0 - rho * np.cos(th))


def path(g):
    """an outline as a short SVG path in whole units: M x,y l dx,dy … Z; islands smaller than a dot are left out"""
    out = []
    for p in (g.geoms if hasattr(g, 'geoms') else [g]):
        for ring in [p.exterior, *p.interiors]:
            pts = []
            for x, y in ring.coords[:-1]:
                q = (round(x), round(y))
                if not pts or q != pts[-1]:
                    pts.append(q)
            if len(pts) > 2 and abs(shapely.Polygon(pts).area) >= 6:
                d = ' '.join(f'{b[0] - a[0]} {b[1] - a[1]}' for a, b in zip(pts, pts[1:]))
                out.append(f'M{pts[0][0]} {pts[0][1]}l{d}Z')
    return ''.join(out).replace(' -', '-')


def draw(ovt):
    t = pq.read_table(os.path.join(ovt, 'kz_division_area.parquet'), columns=['geometry', 'subtype', 'class', 'region'])
    g, code = [], []
    for r in t.to_pylist():
        if r['subtype'] == 'region' and r['class'] == 'land':
            g.append(shapely.transform(shapely.from_wkb(r['geometry']), lambda a: np.stack(albers(a[:, 0], a[:, 1]), 1)))
            code.append(r['region'].split('-')[1])
    if set(code) != set(OBLASTS):
        raise SystemExit('oblast outlines differ from the list: ' + ', '.join(sorted(set(code) ^ set(OBLASTS))))
    # neighbours share their border: simplified together, they still meet without gaps
    small = [c in ('71', '75', '79') for c in code]
    s = shapely.coverage_simplify(g, DETAIL)
    x0, y0, x1, y1 = shapely.total_bounds(np.array(g))
    k = (WIDTH - 8) / (x1 - x0)
    at = lambda x, y: (4 + (x - x0) * k, 4 + (y - y0) * k)
    obl = []
    for q, whole, c, tiny in zip(s, g, code, small):
        q = affinity.affine_transform(whole.simplify(3) if tiny else q, [k, 0, 0, k, 4 - x0 * k, 4 - y0 * k])
        lab = shapely.maximum_inscribed_circle(max(q.geoms, key=lambda p: p.area) if hasattr(q, 'geoms') else q, tolerance=1).coords[0]
        obl.append([c, *OBLASTS[c], round(lab[0]), round(lab[1]), path(q)])
    obl.sort(key=lambda o: list(OBLASTS).index(o[0]))
    return {'w': WIDTH, 'h': round((y1 - y0) * k + 8), 'obl': obl}, at


def main(ovt, data):
    kmap, at = draw(ovt)
    cities, places = [], {}
    for cid, c in CITIES.items():
        recs = [json.loads(l.rstrip(',\n')) for l in open(os.path.join(data, cid + '.json'), encoding='utf-8') if l.startswith('["meta"') or l.startswith('["dist"')]
        meta, dists = recs[0][1], recs[1:]
        extra = {k for d in dists for k in d[6]} - set(KEYS)
        if extra:
            raise SystemExit(f'{cid}: figures the catalogue does not know: {extra}')
        sat = (meta.get('sat') or {}).get('city') or {}
        x, y = at(*(float(v) for v in albers(c['lon'], c['lat'])))
        cities.append({'id': cid, 'ob': c['ob'], 'at': [round(x), round(y)], 'lst': sat.get('lst'), 'veg': sat.get('veg'),
                       'ds': [[d[2], d[3], d[8], d[4], [round(v * meta['u']) for v in d[5]], [d[6].get(k) for k in KEYS]] for d in dists]})
        whole = lambda k, v: v if v is None or k in ('hmean', 'lst') else round(v)
        places[cid] = [[ru, kk if kk != ru else '', en, px, pz, di, [whole(k, m.get(k)) for k in PKEYS]] for ru, en, kk, px, pz, di, m in json.load(open(os.path.join(ovt, cid + '_places.json')))]
    for name, obj in (('kz.json', {'v': 1, 'keys': KEYS, 'map': kmap, 'cities': cities}), ('places.json', {'v': 1, 'keys': PKEYS, 'cities': places})):
        raw = json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode()
        open(os.path.join(data, name), 'wb').write(raw)
        print(f'{name}: {len(raw) / 1024:.0f} KB, {len(gzip.compress(raw, 9)) / 1024:.0f} KB compressed')
    print(sum(len(c['ds']) for c in cities), 'districts,', sum(map(len, places.values())), 'microdistricts')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'ovt', sys.argv[2] if len(sys.argv) > 2 else '../data')
