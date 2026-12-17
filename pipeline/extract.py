#!/usr/bin/env python3
"""UrbanTwin: OpenStreetMap extract -> compact city file (JSON array, one record per line).

Usage: extract.py CONFIG_JSON CITY_ID IN.osm.pbf OUT.json
Coordinates: local metres around the city centre, x east, z south, stored as ints in units of U metres.
"""
import sys, json, math, re, time
import numpy as np
import osmium
import shapely
from shapely import wkb as swkb
from shapely.geometry import Polygon, MultiPolygon, LineString, MultiLineString, Point, box, GeometryCollection
from shapely.ops import unary_union

U = 0.5            # metres per stored unit
TILE = 1500.0      # building tile size, m

ROADS = {'motorway': 0, 'trunk': 0, 'motorway_link': 1, 'trunk_link': 1, 'primary': 1, 'primary_link': 2,
         'secondary': 2, 'secondary_link': 3, 'tertiary': 3, 'tertiary_link': 4, 'unclassified': 4,
         'residential': 4, 'road': 4, 'living_street': 5, 'service': 5, 'pedestrian': 6}
ROAD_W = [22, 17, 13, 10, 7.5, 4.5, 6]          # carriageway width per class, m (for metrics)
SKIP_SERVICE = {'parking_aisle', 'driveway', 'drive-through', 'emergency_access'}
HOUSE = {'house', 'detached', 'semidetached_house', 'bungalow', 'cabin', 'farm', 'terrace', 'static_caravan'}
SMALL = {'garage', 'garages', 'shed', 'hut', 'kiosk', 'carport', 'roof', 'service', 'toilets', 'greenhouse',
         'barn', 'container', 'storage_tank', 'transformer_tower', 'gatehouse', 'guardhouse'}
GREEN_PARK = {('leisure', 'park'), ('leisure', 'garden'), ('leisure', 'recreation_ground'), ('landuse', 'recreation_ground'),
              ('landuse', 'village_green'), ('leisure', 'nature_reserve'), ('leisure', 'golf_course'), ('leisure', 'dog_park')}
GREEN_WOOD = {('landuse', 'forest'), ('natural', 'wood'), ('landuse', 'orchard'), ('natural', 'scrub'), ('landuse', 'vineyard')}
GREEN_GRASS = {('landuse', 'grass'), ('landuse', 'meadow'), ('natural', 'grassland'), ('natural', 'heath'),
               ('landuse', 'cemetery'), ('landuse', 'allotments'), ('landuse', 'plant_nursery')}


def fnum(v):
    if v is None:
        return None
    m = re.match(r'^\s*(-?[0-9]+(?:[.,][0-9]+)?)', str(v))
    if not m:
        return None
    try:
        return float(m.group(1).replace(',', '.'))
    except ValueError:
        return None


class Collector(osmium.SimpleHandler):
    def __init__(self, proj):
        super().__init__()
        self.P = proj
        self.f = osmium.geom.WKBFactory()
        self.roads, self.rails, self.waterways = [], [], []
        self.blds, self.parts = [], []
        self.water, self.green, self.ind, self.admin = [], [], [], []
        self.places, self.stops, self.trees, self.marks = [], [], [], []

    # ---- helpers
    def line(self, w):
        pts = []
        for nd in w.nodes:
            if nd.location.valid():
                pts.append(self.P(nd.location.lon, nd.location.lat))
        return pts

    def geom(self, a):
        try:
            g = swkb.loads(self.f.create_multipolygon(a), hex=True)
        except Exception:
            return None
        if g.is_empty:
            return None
        return shapely.transform(g, self.P.arr)

    # ---- nodes
    def node(self, n):
        t = n.tags
        if not len(t):
            return
        if not n.location.valid():
            return
        pl = t.get('place')
        if pl in ('suburb', 'quarter', 'neighbourhood', 'borough') and t.get('name'):
            self.places.append((pl, names(t), self.P(n.location.lon, n.location.lat)))
        if (t.get('highway') == 'bus_stop' or t.get('public_transport') in ('platform', 'stop_position')
                or t.get('railway') in ('tram_stop', 'station', 'halt') or t.get('amenity') == 'bus_station'):
            self.stops.append(self.P(n.location.lon, n.location.lat))
        if t.get('natural') == 'tree':
            self.trees.append(self.P(n.location.lon, n.location.lat))
        if t.get('name') and (t.get('tourism') in ('attraction', 'viewpoint', 'museum') or t.get('historic') in ('monument', 'memorial')
                              or t.get('man_made') == 'tower'):
            self.marks.append((names(t), self.P(n.location.lon, n.location.lat), t.get('tourism') or t.get('historic') or 'tower', t.get('wikidata') or ''))

    # ---- ways (linear features)
    def way(self, w):
        t = w.tags
        if not len(t):
            return
        hw = t.get('highway')
        tunnel = t.get('tunnel') in ('yes', 'building_passage', 'culvert') or t.get('location') == 'underground'
        if hw in ROADS and not tunnel and t.get('area') != 'yes':
            if hw == 'service' and t.get('service') in SKIP_SERVICE:
                return
            pts = self.line(w)
            if len(pts) >= 2:
                self.roads.append((ROADS[hw], pts, t.get('name:ru') or t.get('name') or ''))
            return
        rw = t.get('railway')
        if rw in ('rail', 'light_rail', 'tram', 'narrow_gauge') and not tunnel and t.get('service') not in ('yard', 'siding', 'spur'):
            pts = self.line(w)
            if len(pts) >= 2:
                self.rails.append((0 if rw in ('rail', 'narrow_gauge') else 1, pts))
            return
        ww = t.get('waterway')
        if ww in ('river', 'canal', 'stream') and not tunnel:
            pts = self.line(w)
            if len(pts) >= 2:
                width = fnum(t.get('width')) or {'river': 22.0, 'canal': 9.0, 'stream': 3.5}[ww]
                self.waterways.append((min(width, 120.0), pts))
            return
        if t.get('natural') == 'tree_row':
            pts = self.line(w)
            if len(pts) >= 2:
                self.trees.extend(densify_pts(pts, 9.0))

    # ---- areas (closed ways + multipolygon / boundary relations)
    def area(self, a):
        t = a.tags
        if not len(t):
            return
        b = t.get('building')
        bp = t.get('building:part')
        if (b and b != 'no') or (bp and bp != 'no'):
            if t.get('location') == 'underground' or t.get('layer', '0').startswith('-') and t.get('building') in ('no', None):
                return
            g = self.geom(a)
            if g is None:
                return
            rec = (g, b or 'part', heights(t), t.get('name') or '', a.orig_id(), bool(bp and bp != 'no'))
            (self.parts if rec[5] and not (b and b != 'no') else self.blds).append(rec)
            return
        kind = None
        if t.get('natural') == 'water' or t.get('waterway') == 'riverbank' or t.get('landuse') in ('reservoir', 'basin'):
            kind = 'water'
        else:
            for k, v in t:
                if (k, v) in GREEN_PARK:
                    kind = 'park'; break
                if (k, v) in GREEN_WOOD:
                    kind = 'wood'; break
                if (k, v) in GREEN_GRASS:
                    kind = 'grass'; break
        if kind:
            g = self.geom(a)
            if g is not None:
                (self.water if kind == 'water' else self.green).append((kind, g))
            return
        if t.get('landuse') == 'industrial':
            g = self.geom(a)
            if g is not None:
                self.ind.append(g)
            return
        if t.get('boundary') == 'administrative' and t.get('admin_level') and t.get('name') and not a.from_way():
            g = self.geom(a)
            if g is not None:
                self.admin.append((t.get('admin_level'), names(t), g, a.orig_id()))
            return
        if t.get('boundary') == 'administrative' and t.get('admin_level') and t.get('name') and a.from_way():
            g = self.geom(a)
            if g is not None:
                self.admin.append((t.get('admin_level'), names(t), g, -a.orig_id()))


def names(t):
    nm = t.get('name') or ''
    return {'ru': t.get('name:ru') or nm, 'en': t.get('name:en') or t.get('int_name') or '', 'kk': t.get('name:kk') or '', 'name': nm}


def heights(t):
    h = fnum(t.get('height')) or fnum(t.get('building:height'))
    lv = fnum(t.get('building:levels')) or fnum(t.get('levels'))
    rl = fnum(t.get('roof:levels')) or 0.0
    mh = fnum(t.get('min_height'))
    if mh is None and t.get('building:min_level') is not None:
        ml = fnum(t.get('building:min_level'))
        mh = ml * 3.0 if ml is not None else None
    return (h, lv, rl, mh or 0.0)


def densify_pts(pts, step):
    out = []
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        L = math.hypot(x1 - x0, z1 - z0)
        k = max(1, int(L / step))
        for i in range(k):
            out.append((x0 + (x1 - x0) * i / k, z0 + (z1 - z0) * i / k))
    out.append(pts[-1])
    return out


class Proj:
    def __init__(self, lat0, lon0):
        self.lat0, self.lon0 = lat0, lon0
        p = math.radians(lat0)
        self.kz = 111132.954 - 559.822 * math.cos(2 * p) + 1.175 * math.cos(4 * p)
        self.kx = 111412.84 * math.cos(p) - 93.5 * math.cos(3 * p)

    def __call__(self, lon, lat):
        return ((lon - self.lon0) * self.kx, -(lat - self.lat0) * self.kz)

    def arr(self, a):
        out = np.empty_like(a)
        out[:, 0] = (a[:, 0] - self.lon0) * self.kx
        out[:, 1] = -(a[:, 1] - self.lat0) * self.kz
        return out

    def inv(self, x, z):
        return (self.lon0 + x / self.kx, self.lat0 - z / self.kz)


def jit(i, a=0.12):
    return 1.0 + a * ((((i * 2654435761) & 0xffffffff) / 4294967296.0) - 0.5) * 2


def bld_height(btype, ht, area, oid):
    h, lv, rl, mh = ht
    est = False
    if h is None and lv is not None:
        h = lv * 3.0 + rl * 2.2 + (0.8 if lv >= 2 else 0.4)
    if h is None:
        est = True
        if btype in SMALL:
            h = 3.0
        elif btype in HOUSE:
            h = 4.6 if area < 110 else 6.2
        elif btype in ('apartments', 'dormitory', 'hotel'):
            h = 15.6 if area > 220 else 9.4
        elif btype == 'residential':
            h = 5.8 if area < 200 else 15.6
        elif btype in ('commercial', 'retail', 'office', 'supermarket', 'mall'):
            h = 12.0 if area > 3000 else 9.0
        elif btype in ('industrial', 'warehouse', 'hangar', 'manufacture', 'factory'):
            h = 8.5
        elif btype in ('school', 'university', 'college', 'kindergarten', 'hospital', 'public', 'civic', 'government', 'train_station'):
            h = 11.0
        elif btype in ('mosque', 'church', 'cathedral', 'religious', 'temple', 'chapel'):
            h = 14.0
        else:
            h = 3.0 if area < 40 else 4.6 if area < 150 else 6.4 if area < 320 else 12.0 if area < 900 else 15.0 if area < 2600 else 11.0
        h *= jit(oid)
    h = max(2.4, min(h, 420.0))
    mh = max(0.0, min(mh, h - 1.0))
    lv_est = lv if lv is not None else max(1.0, round(h / 3.1))
    return h, mh, lv_est, est


def q(v):
    return int(round(v / U))


def ring_ints(coords, ox=0.0, oz=0.0):
    """closed ring (shapely coords, last == first) -> [n, x0, z0, dx, dz, ...] with quantised deltas, duplicates removed"""
    pts = []
    for x, z in list(coords)[:-1]:
        p = (q(x - ox), q(z - oz))
        if not pts or p != pts[-1]:
            pts.append(p)
    if len(pts) > 1 and pts[0] == pts[-1]:
        pts.pop()
    if len(pts) < 3:
        return None
    out = [len(pts), pts[0][0], pts[0][1]]
    for (a, b), (c, d) in zip(pts, pts[1:]):
        out += [c - a, d - b]
    return out


def line_ints(coords, ox=0.0, oz=0.0):
    pts = []
    for x, z in coords:
        p = (q(x - ox), q(z - oz))
        if not pts or p != pts[-1]:
            pts.append(p)
    if len(pts) < 2:
        return None
    out = [len(pts), pts[0][0], pts[0][1]]
    for (a, b), (c, d) in zip(pts, pts[1:]):
        out += [c - a, d - b]
    return out


def polys_of(g):
    if g is None or g.is_empty:
        return []
    if isinstance(g, Polygon):
        return [g]
    if isinstance(g, (MultiPolygon, GeometryCollection)):
        out = []
        for x in g.geoms:
            out += polys_of(x)
        return out
    return []


def lines_of(g):
    if g is None or g.is_empty:
        return []
    if isinstance(g, LineString):
        return [g]
    if isinstance(g, (MultiLineString, GeometryCollection)):
        out = []
        for x in g.geoms:
            out += lines_of(x)
        return out
    return []


def poly_ints(p, ox=0.0, oz=0.0, holes=True, min_hole=0.0):
    p = shapely.geometry.polygon.orient(p, 1.0)  # outer CCW in x/z maths frame
    r = ring_ints(p.exterior.coords, ox, oz)
    if r is None:
        return None
    rings = [r]
    if holes:
        for h in p.interiors:
            if min_hole and Polygon(h).area < min_hole:
                continue
            hr = ring_ints(h.coords, ox, oz)
            if hr:
                rings.append(hr)
    out = [len(rings)]
    for rr in rings:
        out += rr
    return out


def main():
    cfg_all = json.load(open(sys.argv[1]))
    cid, pbf, out = sys.argv[2], sys.argv[3], sys.argv[4]
    cfg = cfg_all[cid]
    t0 = time.time()
    P = Proj(cfg['lat'], cfg['lon'])
    H = Collector(P)
    H.apply_file(pbf, locations=True, idx='flex_mem')
    log = lambda *a: print(f'[{cid} {time.time() - t0:6.1f}s]', *a, flush=True)
    log('read: roads', len(H.roads), 'blds', len(H.blds), 'parts', len(H.parts), 'water', len(H.water), 'green', len(H.green),
        'admin', len(H.admin), 'places', len(H.places), 'stops', len(H.stops), 'trees', len(H.trees))

    # ---------- region: city boundary ----------
    half = cfg.get('half_km', 12) * 1000.0
    bb = box(-half * cfg.get('ax', 1.0), -half * cfg.get('az', 1.0), half * cfg.get('ax', 1.0), half * cfg.get('az', 1.0))
    city = None
    want = set(x.lower() for x in cfg.get('names', []))
    cands = [a for a in H.admin if (a[1]['name'].lower() in want or a[1]['ru'].lower() in want or a[1]['en'].lower() in want)
             and a[2].contains(Point(0, 0))]
    if cfg.get('city_level'):
        cands = [a for a in cands if a[0] == str(cfg['city_level'])] or cands
    if cands:
        cands.sort(key=lambda a: a[2].area)
        city = cands[0][2].buffer(0)
        log('city boundary:', cands[0][1]['name'], 'level', cands[0][0], f'{city.area / 1e6:.0f} km2')
    region = (city.intersection(bb) if city is not None else bb).buffer(0)
    clip = region.buffer(250).intersection(bb)
    prep_clip = shapely.prepared.prep(clip)

    # ---------- districts ----------
    dists = []
    mode = cfg.get('districts', 'admin')
    if mode == 'admin':
        lvl = str(cfg.get('dist_level', ''))
        A = [a for a in H.admin if a[0] == lvl] if lvl else []
        if city is not None:
            A = [a for a in A if city.buffer(500).contains(a[2].representative_point())]
        inc = set(x.lower() for x in cfg.get('dist_include', []))
        if inc:
            A = [a for a in A if any(s in (a[1]['name'] + ' ' + a[1]['ru']).lower() for s in inc)]
        exc = set(x.lower() for x in cfg.get('dist_exclude', []))
        A = [a for a in A if not any(s in (a[1]['name'] + ' ' + a[1]['ru']).lower() for s in exc)]
        seen = set()
        for lv, nm, g, oid in sorted(A, key=lambda a: -a[2].area):
            key = nm['name']
            if key in seen:
                continue
            seen.add(key)
            gg = g.intersection(region).buffer(0)
            if gg.area > 2e6:
                dists.append({'nm': nm, 'g': gg})
        log('admin districts:', [d['nm']['name'] for d in dists])
    if mode == 'zones' or len(dists) < 3:
        # Voronoi zones around named neighbourhoods inside the urban area
        built = unary_union([b[0].centroid.buffer(140) for b in H.blds if prep_clip.contains(b[0].centroid)][:200000])
        urban = built.buffer(-60).buffer(260).intersection(region).buffer(0)
        urban = max(polys_of(urban), key=lambda p: p.area) if cfg.get('main_only') else urban
        pts, seen = [], set()
        wanted = cfg.get('zones')
        for pl, nm, (x, z) in H.places:
            key = nm['name']
            if key in seen or not urban.contains(Point(x, z)):
                continue
            if wanted and not any(w.lower() in (nm['name'] + ' ' + nm['ru']).lower() for w in wanted):
                continue
            seen.add(key)
            pts.append((nm, x, z, pl))
        log('zone seeds:', len(pts), [p[0]['name'] for p in pts][:40])
        if len(pts) >= 3:
            from shapely.ops import voronoi_diagram
            mp = shapely.MultiPoint([(x, z) for _, x, z, _ in pts])
            vd = voronoi_diagram(mp, envelope=urban.envelope.buffer(2000))
            cells = list(vd.geoms)
            zs = []
            for nm, x, z, pl in pts:
                c = next((c for c in cells if c.contains(Point(x, z))), None)
                if c is None:
                    continue
                gg = c.intersection(urban).buffer(0)
                if gg.area > 0:
                    zs.append({'nm': nm, 'g': gg})
            # merge small zones into their largest-border neighbour
            min_a = cfg.get('min_zone_km2', 3.0) * 1e6
            changed = True
            while changed and len(zs) > 3:
                changed = False
                zs.sort(key=lambda d: d['g'].area)
                if zs[0]['g'].area < min_a:
                    s = zs.pop(0)
                    best = max(zs, key=lambda d: d['g'].buffer(5).intersection(s['g'].buffer(5)).area)
                    best['g'] = unary_union([best['g'], s['g']]).buffer(1).buffer(-1)
                    changed = True
            dists = zs
            log('zones:', [(d['nm']['name'], round(d['g'].area / 1e6, 1)) for d in dists])
    # names override
    ren = cfg.get('rename', {})
    for d in dists:
        r = ren.get(d['nm']['name'])
        if r:
            d['nm'] = {**d['nm'], 'ru': r[0], 'en': r[1]}
    dists.sort(key=lambda d: (-d['g'].centroid.y, d['g'].centroid.x))

    # ---------- buildings ----------
    parts = [p for p in H.parts if prep_clip.contains(p[0].representative_point())]
    part_tree = shapely.STRtree([p[0].representative_point() for p in parts]) if parts else None
    blds = []
    for g, bt, ht, nm, oid, isp in H.blds:
        rp = g.representative_point()
        if not prep_clip.contains(rp):
            continue
        if part_tree is not None:
            hits = part_tree.query(g, predicate='contains')
            if len(hits):
                continue  # outline replaced by its parts
        blds.append((g, bt, ht, nm, oid))
    for g, bt, ht, nm, oid, isp in parts:
        blds.append((g, 'part', ht, nm, oid))
    log('buildings kept', len(blds))

    out_b = {}
    rec_b = []  # for metrics: (x, z, area, h, levels, btype, est)
    n_vert = 0
    for g, bt, ht, nm, oid in blds:
        for p in polys_of(g):
            a = p.area
            if a < 9.0:
                continue
            ps = p.simplify(0.35, preserve_topology=True)
            if ps.is_empty or not isinstance(ps, Polygon) or ps.area < 6.0:
                continue
            h, mh, lv, est = bld_height(bt, ht, a, oid)
            c = ps.centroid
            tx, tz = int(math.floor(c.x / TILE)), int(math.floor(c.y / TILE))
            enc = poly_ints(ps, tx * TILE, tz * TILE, holes=a > 400, min_hole=30.0)
            if enc is None:
                continue
            out_b.setdefault((tx, tz), []).extend([int(round(h * 10)), int(round(mh * 10))] + enc)
            n_vert += sum(1 for _ in ps.exterior.coords) - 1
            if not bt == 'part' or mh < 1:
                rec_b.append((c.x, c.y, a, h, lv, bt, est))
    log('building tiles', len(out_b), 'verts', n_vert)

    # ---------- roads, rails, waterways ----------
    road_rec = {}
    road_len = []
    for cls, pts, nm in H.roads:
        ls = LineString(pts)
        if not prep_clip.intersects(ls):
            continue
        for l in lines_of(ls.intersection(clip)):
            l = l.simplify(0.8, preserve_topology=False)
            enc = line_ints(l.coords)
            if enc:
                road_rec.setdefault(cls, []).extend(enc)
                road_len.append((cls, l))
    rails = []
    for cls, pts in H.rails:
        ls = LineString(pts)
        for l in lines_of(ls.intersection(clip)):
            enc = line_ints(l.simplify(1.0).coords)
            if enc:
                rails.extend([cls] + enc)
    wways = []
    for wd, pts in H.waterways:
        ls = LineString(pts)
        for l in lines_of(ls.intersection(clip)):
            enc = line_ints(l.simplify(1.5).coords)
            if enc:
                wways.extend([int(round(wd))] + enc)
    log('roads', sum(len(v) for v in road_rec.values()), 'ints; rails', len(rails), 'waterways', len(wways))

    # ---------- water & green polygons ----------
    def poly_layer(items, tol, min_a):
        res = []
        for it in items:
            g = it[1]
            if not prep_clip.intersects(g):
                continue
            for p in polys_of(g.intersection(clip).buffer(0)):
                if p.area < min_a:
                    continue
                ps = p.simplify(tol, preserve_topology=True)
                for pp in polys_of(ps):
                    enc = poly_ints(pp, holes=True, min_hole=min_a)
                    if enc:
                        res.append((it[0], pp, enc))
        return res
    water = poly_layer(H.water, 1.5, 150.0)
    green = poly_layer(H.green, 1.5, 120.0)
    log('water polys', len(water), 'green polys', len(green))

    # ---------- metrics per district ----------
    green_u = unary_union([p for _, p, _ in green]).buffer(0) if green else Polygon()
    water_u = unary_union([p for _, p, _ in water]).buffer(0) if water else Polygon()
    ind_u = unary_union([p for p in (g.intersection(clip) for g in H.ind) if not p.is_empty]).buffer(0) if H.ind else Polygon()
    stops = [(x, z) for x, z in H.stops if prep_clip.contains(Point(x, z))]
    stops_u = unary_union([Point(x, z).buffer(400, 12) for x, z in stops]) if stops else Polygon()
    B = np.array([(r[0], r[1], r[2], r[3], r[4]) for r in rec_b]) if rec_b else np.zeros((0, 5))
    bt = [r[5] for r in rec_b]
    is_house = np.array([(t in HOUSE) or (t in ('yes', 'residential') and 40 <= r[2] <= 320 and r[4] <= 2.5) for t, r in zip(bt, rec_b)], dtype=bool) if rec_b else np.zeros(0, bool)
    is_small = np.array([t in SMALL for t in bt], dtype=bool) if rec_b else np.zeros(0, bool)
    is_res = np.array([(t in HOUSE) or t in ('apartments', 'residential', 'dormitory') or (t == 'yes' and r[2] >= 40) for t, r in zip(bt, rec_b)], dtype=bool) if rec_b else np.zeros(0, bool)
    bpts = shapely.points(B[:, 0], B[:, 1]) if len(B) else np.array([])
    in_stop = shapely.contains_xy(stops_u, B[:, 0], B[:, 1]) if len(B) and stops else np.zeros(len(B), bool)
    tot = {'n': 0}
    for d in dists:
        g = d['g']
        A = g.area
        pg = shapely.prepared.prep(g)
        inside = shapely.contains_xy(g, B[:, 0], B[:, 1]) if len(B) else np.zeros(0, bool)
        fa = B[inside, 2].sum() if len(B) else 0.0
        floor = (B[inside, 2] * B[inside, 4]).sum() if len(B) else 0.0
        res_a = B[inside & is_res, 2].sum() if len(B) else 0.0
        house_a = B[inside & is_house, 2].sum() if len(B) else 0.0
        cov_a = B[inside & in_stop & ~is_small, 2].sum() if len(B) else 0.0
        all_a = B[inside & ~is_small, 2].sum() if len(B) else 0.0
        rl = sum(l.intersection(g).length for c, l in road_len if c <= 5 and pg.intersects(l))
        hs = B[inside, 3] if len(B) else np.zeros(0)
        d['m'] = {
            'area': round(A / 1e6, 2),
            'green': round(100 * green_u.intersection(g).area / A, 1),
            'water': round(100 * water_u.intersection(g).area / A, 1),
            'built': round(100 * fa / A, 1),
            'far': round(floor / A, 3),
            'priv': round(100 * house_a / res_a, 1) if res_a > 0 else 0.0,
            'ind': round(100 * ind_u.intersection(g).area / A, 1),
            'stops': int(sum(1 for x, z in stops if pg.contains(Point(x, z)))),
            'cover': round(100 * cov_a / all_a, 1) if all_a > 0 else 0.0,
            'roads': round(rl / 1000 / (A / 1e6), 2),
            'nb': int(inside.sum()),
            'hmean': round(float(hs.mean()), 1) if len(hs) else 0.0,
            'tall': int((hs >= 30).sum()) if len(hs) else 0,
        }
        tot['n'] += d['m']['nb']
    log('metrics:', [(d['nm']['name'], d['m']['green'], d['m']['built'], d['m']['priv'], d['m']['cover']) for d in dists])

    # ---------- landmarks ----------
    marks = []
    for nm, (x, z), kind, wd in H.marks:
        if prep_clip.contains(Point(x, z)):
            marks.append([nm['ru'] or nm['name'], nm['en'], q(x), q(z), kind])
    tall = sorted([(r[3], r[0], r[1]) for r in rec_b if r[3] >= 60], reverse=True)[:12]

    # ---------- trees ----------
    trees = [(x, z) for x, z in H.trees if prep_clip.contains(Point(x, z))]
    tre = []
    px = pz = 0
    for x, z in trees[:60000]:
        a, b = q(x), q(z)
        tre += [a - px, b - pz]
        px, pz = a, b

    # ---------- write ----------
    minx, minz, maxx, maxz = clip.bounds
    meta = {'v': 2, 'id': cid, 'lat': cfg['lat'], 'lon': cfg['lon'], 'u': U, 'tile': TILE,
            'bbox': [q(minx), q(minz), q(maxx), q(maxz)], 'kx': P.kx, 'kz': P.kz,
            'counts': {'buildings': len(rec_b), 'roads_km': round(sum(l.length for _, l in road_len) / 1000), 'stops': len(stops),
                       'green_polys': len(green), 'water_polys': len(water), 'trees': len(trees)},
            'src': cfg.get('src', 'OpenStreetMap'), 'date': cfg.get('date', ''), 'zones': mode == 'zones' or not any(True for _ in [0]) and False,
            'dmode': 'admin' if (mode == 'admin' and len(dists) >= 3 and 'zones' not in cfg) else 'zones'}
    region_enc = [poly_ints(p.simplify(12), holes=False) for p in polys_of(region) if p.area > 1e6]
    lines = []
    lines.append(['meta', meta])
    lines.append(['region', [r for r in region_enc if r]])
    for i, d in enumerate(dists):
        rings = [poly_ints(p.simplify(6, preserve_topology=True), holes=True, min_hole=2e5) for p in polys_of(d['g']) if p.area > 5e4]
        c = d['g'].representative_point()
        lines.append(['dist', i, d['nm']['ru'] or d['nm']['name'], d['nm']['en'], d['nm']['kk'], [q(c.x), q(c.y)], d['m'], [r for r in rings if r]])
    for cls in sorted(road_rec):
        lines.append(['road', cls, road_rec[cls]])
    if rails:
        lines.append(['rail', rails])
    if wways:
        lines.append(['river', wways])
    wenc = []
    for _, p, enc in water:
        wenc.extend(enc)
    if wenc:
        lines.append(['water', wenc])
    for kind in ('park', 'wood', 'grass'):
        genc = []
        for k, p, enc in green:
            if k == kind:
                genc.extend(enc)
        if genc:
            lines.append(['green', kind, genc])
    if stops:
        st, px, pz = [], 0, 0
        for x, z in stops:
            a, b = q(x), q(z)
            st += [a - px, b - pz]
            px, pz = a, b
        lines.append(['stops', st])
    if tre:
        lines.append(['trees', tre])
    if marks:
        lines.append(['marks', marks[:40]])
    for (tx, tz), arr in sorted(out_b.items()):
        lines.append(['bld', tx, tz, arr])
    with open(out, 'w') as f:
        f.write('[\n')
        f.write(',\n'.join(json.dumps(l, ensure_ascii=False, separators=(',', ':')) for l in lines))
        f.write('\n]\n')
    import os
    log('wrote', out, f'{os.path.getsize(out) / 1e6:.2f} MB', 'districts', len(dists), 'buildings', len(rec_b), 'tall', tall[:5])


if __name__ == '__main__':
    main()
