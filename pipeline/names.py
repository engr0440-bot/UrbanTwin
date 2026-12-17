#!/usr/bin/env python3
"""UrbanTwin: street names for search, one small JSON per city.

Reads Overture road segments (ovt/<city>_segment.parquet, made by ovt_fetch.py) and the city map file
(data/<city>.json) for its coordinate frame and boundary. Writes data/<city>_names.json:
  {"v": 1, "streets": [[ru, en, kk, [x0, z0, x1, z1], [[x, z, dx, dz, ...], ...]], ...]}
Metres in the city frame (x east, z south), integers; each line part is delta-coded.
Streets with the same name far apart (different neighbourhoods) become separate entries.

usage: python3 names.py <city|all> [ovt_dir] [data_dir]
"""
import gzip, json, math, os, re, sys
import pyarrow.parquet as pq
import shapely
from shapely.geometry import LineString, MultiLineString, Polygon, MultiPolygon

CITIES = ['astana', 'almaty', 'shymkent', 'karaganda', 'aktobe', 'atyrau', 'oskemen']
TOL = 16.0          # line simplification, metres (keeps Almaty under 150 KB compressed)
JOIN = 250.0        # parts of a same-named street closer than this stay one entry
MIN_LEN = 60.0      # skip named stubs shorter than this


class Proj:
    """same local frame as extract.Proj / the app: x = east, z = south, metres from the city centre"""
    def __init__(self, lat0, lon0):
        p = math.radians(lat0)
        self.lat0, self.lon0 = lat0, lon0
        self.kz = 111132.954 - 559.822 * math.cos(2 * p) + 1.175 * math.cos(4 * p)
        self.kx = 111412.84 * math.cos(p) - 93.5 * math.cos(3 * p)

    def __call__(self, lon, lat):
        return ((lon - self.lon0) * self.kx, -(lat - self.lat0) * self.kz)


def read_poly(a, i, u):
    """decode [k, (n, x0, z0, dx, dz, ...)×k] (units of u) → list of rings in metres, next index"""
    k = a[i]; i += 1
    rings = []
    for _ in range(k):
        n = a[i]; i += 1
        x, z = a[i], a[i + 1]; i += 2
        pts = [(x * u, z * u)]
        for _ in range(n - 1):
            x += a[i]; z += a[i + 1]; i += 2
            pts.append((x * u, z * u))
        rings.append(pts)
    return rings, i


def city_frame(data_dir, city):
    recs = json.load(open(os.path.join(data_dir, city + '.json')))
    meta = next(r[1] for r in recs if r[0] == 'meta')
    u = meta['u']
    polys = []
    for r in recs:
        if r[0] == 'region':
            for p in r[1]:
                rings, _ = read_poly(p, 0, u)
                if len(rings[0]) >= 3:
                    polys.append(Polygon(rings[0], [h for h in rings[1:] if len(h) >= 3]).buffer(0))
    region = MultiPolygon([q for p in polys for q in (p.geoms if hasattr(p, 'geoms') else [p])]) if polys else None
    bb = [v * u for v in meta['bbox']]
    return meta, region, bb


def norm(s):
    return re.sub(r'\s+', ' ', s.lower().replace('ё', 'е')).strip()


def common(names):
    c = names.get('common') or []
    return dict(c) if isinstance(c, list) else dict(c or {})


def encode(line):
    pts = [(int(round(x)), int(round(z))) for x, z in line.coords]
    out = [pts[0][0], pts[0][1]]
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        if (x1, z1) != (x0, z0):
            out += [x1 - x0, z1 - z0]
    return out if len(out) >= 4 else None


def run(city, ovt_dir, data_dir):
    meta, region, bb = city_frame(data_dir, city)
    P = Proj(meta['lat'], meta['lon'])
    t = pq.read_table(os.path.join(ovt_dir, city + '_segment.parquet'), columns=['geometry', 'subtype', 'names'])
    geoms = shapely.from_wkb(t.column('geometry').to_pylist())
    rows = t.select(['subtype', 'names']).to_pylist()
    clip = region.buffer(30) if region is not None else None
    groups = {}
    for g, r in zip(geoms, rows):
        nm = r['names'] or {}
        if r['subtype'] != 'road' or not nm.get('primary') or g is None or g.is_empty:
            continue
        c = common(nm)
        ru = c.get('ru') or nm['primary']
        kk = c.get('kk') or (nm['primary'] if nm['primary'] != ru else '')
        en = c.get('en') or ''
        line = LineString([P(x, y) for x, y in g.coords])
        if clip is not None:
            line = line.intersection(clip)
            if line.is_empty:
                continue
        grp = groups.setdefault(norm(ru), {'ru': ru, 'en': en, 'kk': kk, 'parts': []})
        grp['en'] = grp['en'] or en
        grp['kk'] = grp['kk'] or kk
        grp['parts'] += list(line.geoms) if hasattr(line, 'geoms') else [line]
    streets = []
    for grp in groups.values():
        merged = shapely.line_merge(MultiLineString([p for p in grp['parts'] if p.geom_type == 'LineString' and p.length > 0]))
        parts = list(merged.geoms) if hasattr(merged, 'geoms') else [merged]
        # cluster parts: same name within JOIN metres → one street
        clusters = []
        for p in parts:
            hit = [c for c in clusters if any(p.distance(q) < JOIN for q in c)]
            for c in hit:
                clusters.remove(c)
            clusters.append([p] + [q for c in hit for q in c])
        for c in clusters:
            if sum(p.length for p in c) < MIN_LEN:
                continue
            enc = [e for e in (encode(p.simplify(TOL)) for p in c) if e]
            if not enc:
                continue
            xs = [p.bounds for p in c]
            box = [int(math.floor(min(b[0] for b in xs))), int(math.floor(min(b[1] for b in xs))), int(math.ceil(max(b[2] for b in xs))), int(math.ceil(max(b[3] for b in xs)))]
            box = [max(box[0], math.ceil(bb[0])), max(box[1], math.ceil(bb[1])), min(box[2], math.floor(bb[2])), min(box[3], math.floor(bb[3]))]
            streets.append([grp['ru'], grp['en'], grp['kk'], box, enc])
    streets.sort(key=lambda s: s[0])
    raw = json.dumps({'v': 1, 'streets': streets}, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    open(os.path.join(data_dir, city + '_names.json'), 'wb').write(raw)
    print(f'{city}: {len(streets)} streets, {len(raw) / 1024:.0f} KB raw, {len(gzip.compress(raw, 9)) / 1024:.0f} KB gzip', flush=True)


if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'all'
    ovt = sys.argv[2] if len(sys.argv) > 2 else 'ovt'
    data = sys.argv[3] if len(sys.argv) > 3 else '../data'
    for c in (CITIES if which == 'all' else which.split(',')):
        run(c, ovt, data)
