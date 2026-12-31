#!/usr/bin/env python3
"""UrbanTwin: Overture Maps (OpenStreetMap-based) + Landsat + terrain → compact city file for the app,
and the figures of every named microdistrict (ovt/<city>_places.json, read by catalog.py).
Usage: ovt_city.py CITY [ovt_dir] [data_dir]"""
import sys, os, json, math, re, time
import numpy as np
import pyarrow.parquet as pq
import shapely
from shapely.geometry import Polygon, MultiPolygon, LineString, Point, box
from shapely.ops import unary_union, voronoi_diagram
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from cities import CITIES
from extract import Proj, poly_ints, ring_ints, line_ints, polys_of, lines_of, HOUSE, SMALL, U, TILE
from placenames import key, merge, tidy

HALF = 18000.0
ROADC = {'motorway': 0, 'trunk': 0, 'primary': 1, 'secondary': 2, 'tertiary': 3, 'residential': 4, 'unclassified': 4, 'unknown': 4, 'living_street': 5, 'service': 5, 'pedestrian': 6}
PARK = {('park', 'park'), ('park', 'dog_park'), ('horticulture', 'garden'), ('recreation', 'recreation_ground'), ('recreation', 'golf_course'), ('park', 'nature_reserve')}
GRASS = {('managed', 'grass'), ('agriculture', 'meadow'), ('cemetery', 'cemetery'), ('cemetery', 'grave_yard'), ('horticulture', 'allotments'), ('horticulture', 'flowerbed'), ('grass', 'grassland'), ('shrub', 'scrub'), ('shrub', 'heath'), ('shrub', 'shrub'), ('grass', 'grass')}
WOOD = {('forest', 'wood'), ('forest', 'forest'), ('horticulture', 'orchard'), ('tree', 'tree')}


def log(*a):
    print(f'[{CID} {time.time() - T0:6.1f}s]', *a, flush=True)


def names_of(n):
    n = n or {}
    com = dict(n.get('common') or [])
    p = n.get('primary') or ''
    return {'name': p, 'ru': com.get('ru') or p, 'en': com.get('en') or '', 'kk': com.get('kk') or ''}


def flags_has(flags, key):
    if not flags:
        return False
    for f in flags:
        if f and key in (f.get('values') or []) and not f.get('between'):
            return True
    return False


def load(t, cols=None):
    p = os.path.join(OVT, f'{CID}_{t}.parquet')
    if not os.path.exists(p):
        return None
    return pq.read_table(p, columns=cols)


def geoms(tbl):
    g = shapely.from_wkb(np.array(tbl.column('geometry').to_pylist(), dtype=object))
    return shapely.transform(g, P.arr)


def short(ru):
    s = ru.replace('район ', '').replace(' район', '').strip()
    return s[:1].upper() + s[1:]


def short_kk(kk):
    s = kk.replace(' ауданы', '').strip()
    return s[:1].upper() + s[1:]


def city_region(cfg, dg, drows, bb):
    """the city: the union of its outlines on the map (the largest one for each name) and of the boxes added by hand"""
    out = []
    for sub, nm in cfg['region']:
        best = None
        for g, r in zip(dg, drows):
            if r['subtype'] == sub and r['class'] == 'land' and (r['names'] or {}).get('primary') == nm and (best is None or g.area > best.area):
                best = g
        if best is None:
            raise SystemExit(f'{CID}: no outline of {nm} ({sub}) in the data')
        out.append(shapely.make_valid(best))
    for x0, z0, x1, z1 in cfg.get('extra', []):
        out.append(box(x0 * 1000, z0 * 1000, x1 * 1000, z1 * 1000))
    # neighbouring outlines leave hairline gaps between them: close these
    g = unary_union(out) if len(out) == 1 else unary_union(out).buffer(60, join_style=2).buffer(-60, join_style=2)
    g = g.intersection(bb).buffer(0)
    return unary_union([p for p in polys_of(g) if p.area > 2e6])


def named_places(region, dists, dg, drows):
    """neighbourhoods with a name on the open map: points and outlines first, then street and stop names that mention a microdistrict"""
    found = []
    for rank, t in enumerate(('division', 'landuse', 'segment', 'infra')):
        tbl = load(t)
        rows = tbl.select([k for k in ('names', 'class', 'subtype') if k in tbl.column_names]).to_pylist()
        for g, r in zip(geoms(tbl), rows):
            n = names_of(r['names'])
            if not n['name'] or g is None or g.is_empty or t == 'landuse' and r['class'] != 'residential' or t == 'division' and r['subtype'] not in ('locality', 'macrohood', 'neighborhood', 'microhood'):
                continue
            if t in ('segment', 'infra') and not re.search(r'микрорайон|мкр|шағын ?ауд|ықшам ?ауд', f"{n['name']} {n['ru']}".lower()):
                continue
            c = g if g.geom_type == 'Point' else g.representative_point()
            nm = tidy(n['name'], n['ru'], n['en'], n['kk'])
            if nm and region.contains(c) and key(nm[0]) != key(names_of({'primary': CITIES[CID]['n'][0]})['ru']):
                found.append((*nm, c.x, c.y, rank))
    # what already is a district or a zone of the app is not listed twice
    zones = [({key(d['nm']['ru']), key(d['label']), key(d['kk'])}, d['g']) for d in dists]
    return [f for f in merge(found) if not any(key(f[0]) in ks and g.distance(Point(f[3], f[4])) < 2000 for ks, g in zones)]


def main():
    global P
    cfg = CITIES[CID]
    P = Proj(cfg['lat'], cfg['lon'])
    bb = box(-HALF, -HALF, HALF, HALF)

    # ---------- region & districts ----------
    da = load('division_area')
    dg = geoms(da)
    drows = da.select(['subtype', 'admin_level', 'class', 'names']).to_pylist()
    region = city_region(cfg, dg, drows, bb)
    log('region', f'{region.area / 1e6:.0f} km2')
    dists = []
    if cfg['mode'] == 'admin':
        for g, r in zip(dg, drows):
            if r['subtype'] != 'county' or r['class'] != 'land':
                continue
            n = names_of(r['names'])
            if n['name'] in cfg.get('exclude', []):
                continue
            g = shapely.make_valid(g)
            inter = g.intersection(region)
            if inter.area < 2e6 or inter.area / max(g.area, 1) < 0.6:
                continue
            dists.append({'nm': n, 'g': inter.buffer(0)})
        log('districts', [(d['nm']['ru'], round(d['g'].area / 1e6)) for d in dists])
    # ---------- buildings ----------
    bt = load('building', ['geometry', 'height', 'min_height', 'num_floors', 'min_floor', 'subtype', 'class', 'has_parts', 'is_underground', 'names'])
    bg = geoms(bt)
    H = np.array([x if x is not None else np.nan for x in bt.column('height').to_pylist()], dtype=float)
    MH = np.array([x if x is not None else 0.0 for x in bt.column('min_height').to_pylist()], dtype=float)
    NF = np.array([x if x is not None else np.nan for x in bt.column('num_floors').to_pylist()], dtype=float)
    CL = np.array([x or '' for x in bt.column('class').to_pylist()], dtype=object)
    SB = np.array([x or '' for x in bt.column('subtype').to_pylist()], dtype=object)
    HP = np.array([bool(x) for x in bt.column('has_parts').to_pylist()])
    UG = np.array([bool(x) for x in bt.column('is_underground').to_pylist()])
    keep = ~UG & ~HP
    # parts replace outlines that have them
    pt = load('part', ['geometry', 'height', 'min_height', 'num_floors', 'min_floor', 'is_underground'])
    if pt is not None and pt.num_rows:
        pg = geoms(pt)
        pH = np.array([x if x is not None else np.nan for x in pt.column('height').to_pylist()], dtype=float)
        pMH = np.array([x if x is not None else 0.0 for x in pt.column('min_height').to_pylist()], dtype=float)
        pNF = np.array([x if x is not None else np.nan for x in pt.column('num_floors').to_pylist()], dtype=float)
        pUG = np.array([bool(x) for x in pt.column('is_underground').to_pylist()])
        pk = ~pUG
        bg = np.concatenate([bg[keep], pg[pk]]); H = np.concatenate([H[keep], pH[pk]]); MH = np.concatenate([MH[keep], pMH[pk]])
        NF = np.concatenate([NF[keep], pNF[pk]]); CL = np.concatenate([CL[keep], np.array(['part'] * pk.sum(), dtype=object)]); SB = np.concatenate([SB[keep], np.array([''] * pk.sum(), dtype=object)])
    else:
        bg, H, MH, NF, CL, SB = bg[keep], H[keep], MH[keep], NF[keep], CL[keep], SB[keep]
    # explode multipolygons
    parts, idx = shapely.get_parts(bg, return_index=True)
    bg, H, MH, NF, CL, SB = parts, H[idx], MH[idx], NF[idx], CL[idx], SB[idx]
    A = shapely.area(bg)
    cen = shapely.centroid(bg)
    cx, cz = shapely.get_x(cen), shapely.get_y(cen)
    inside = shapely.contains_xy(region.buffer(300), cx, cz) & (A >= 14)
    bg, H, MH, NF, CL, SB, A, cx, cz = bg[inside], H[inside], MH[inside], NF[inside], CL[inside], SB[inside], A[inside], cx[inside], cz[inside]
    log('buildings in city', len(bg))
    # land-use context for missing heights
    lu = load('landuse', ['geometry', 'subtype', 'class'])
    lug = geoms(lu)
    lur = lu.select(['subtype', 'class']).to_pylist()
    ctx = np.zeros(len(bg), dtype=np.int8)  # 1 residential, 2 industrial, 3 commercial/retail
    for code, test in ((1, lambda r: r['subtype'] == 'residential' and r['class'] == 'residential'), (2, lambda r: r['class'] in ('industrial',) or r['subtype'] == 'resource_extraction'), (3, lambda r: r['class'] in ('commercial', 'retail'))):
        polys = [g for g, r in zip(lug, lur) if test(r) and g is not None and g.geom_type in ('Polygon', 'MultiPolygon')]
        if not polys:
            continue
        tree = shapely.STRtree(polys)
        hit = tree.query(cen[inside], predicate='within')
        ctx[np.unique(hit[0])] = code
    # heights
    rng = np.random.default_rng(7)
    jit = 1 + 0.12 * (rng.random(len(bg)) - 0.5) * 2
    est = np.isnan(H)
    h = H.copy()
    lv = NF.copy()
    hasf = est & ~np.isnan(NF)
    h[hasf] = NF[hasf] * 3.0 + np.where(NF[hasf] >= 2, 0.8, 0.4)
    est = est & ~hasf
    isH = np.array([c in HOUSE for c in CL]); isS = np.array([c in SMALL for c in CL]); isA = np.array([c in ('apartments', 'dormitory', 'hotel', 'residential') for c in CL])
    isI = np.array([c in ('industrial', 'warehouse', 'hangar', 'manufacture', 'factory') for c in CL]) | (ctx == 2)
    isC = np.array([s in ('commercial', 'civic', 'education', 'medical', 'religious') or c in ('commercial', 'retail', 'office', 'school', 'university', 'hospital', 'kindergarten') for s, c in zip(SB, CL)]) | (ctx == 3)
    g_est = np.select(
        [isS, isH, isA & (A > 220), isA, isI, isC & (A > 2500), isC, (ctx == 1) & (A > 900), (ctx == 1) & (A > 380), A < 40, A < 160, A < 330, A < 900, A < 2600],
        [3.0, np.where(A < 110, 4.6, 6.2), np.where(A > 900, 27.0, 15.6), 9.4, 8.5, 13.0, 10.0, 27.0, 15.6, 3.0, 4.6, 6.4, 12.0, 15.0], default=11.0)
    h[est] = g_est[est] * jit[est]
    h = np.clip(h, 2.4, 420.0)
    MH = np.clip(MH, 0, np.maximum(h - 1, 0))
    lv = np.where(np.isnan(lv), np.maximum(1, np.round(h / 3.1)), lv)
    log('heights: mapped', int((~np.isnan(H)).sum()), 'from floors', int(hasf.sum()), 'estimated', int(est.sum()))
    # boxes vs polygons
    env = shapely.oriented_envelope(bg)
    EA = shapely.area(env)
    nring = shapely.get_num_interior_rings(bg)
    isbox = (A / np.maximum(EA, 1e-6) >= 0.9) & (nring == 0) & (MH < 0.5)
    tiny = isbox & (A < 22)   # sheds and garages: below a pixel at any useful zoom
    log('dropping tiny boxes', int(tiny.sum()))
    ec = shapely.get_coordinates(env[isbox]).reshape(-1, 5, 2) if isbox.any() else np.zeros((0, 5, 2))
    out_box, out_bld = {}, {}
    T = TILE
    bi = np.nonzero(isbox)[0]
    for k, i in enumerate(bi):
        if A[i] < 22:
            continue
        p0, p1, p2 = ec[k, 0], ec[k, 1], ec[k, 2]
        e1, e2 = p1 - p0, p2 - p1
        a, b = float(np.hypot(*e1)), float(np.hypot(*e2))
        ang = math.atan2(e1[1], e1[0]) % math.pi
        c = (p0 + p2) / 2
        tx, tz = int(math.floor(c[0] / T)), int(math.floor(c[1] / T))
        out_box.setdefault((tx, tz), []).extend([int(round((c[0] - tx * T) / U)), int(round((c[1] - tz * T) / U)), max(1, int(round(a / U))), max(1, int(round(b / U))), int(round(ang / math.pi * 1000)) % 1000, int(round(h[i] * 10))])
    pidx = np.nonzero(~isbox)[0]
    simp = shapely.simplify(bg[pidx], 0.35, preserve_topology=True)
    nverts = 0
    for k, i in enumerate(pidx):
        p = simp[k]
        if p is None or p.is_empty or p.geom_type != 'Polygon' or p.area < 8:
            continue
        tx, tz = int(math.floor(cx[i] / T)), int(math.floor(cz[i] / T))
        enc = poly_ints(p, tx * T, tz * T, holes=A[i] > 400, min_hole=30.0)
        if enc is None:
            continue
        out_bld.setdefault((tx, tz), []).extend([int(round(h[i] * 10)), int(round(MH[i] * 10))] + enc)
        nverts += len(p.exterior.coords) - 1
    log('boxes', int(isbox.sum()), 'polygons', len(pidx), 'poly verts', nverts)

    # ---------- zones (cities without district boundaries) ----------
    if cfg['mode'] == 'zones':
        # urban mask from building density (150 m cells)
        cs = 150.0
        gx = np.floor(cx / cs).astype(int); gz = np.floor(cz / cs).astype(int)
        cells = {}
        for x, z in zip(gx, gz):
            cells[(x, z)] = cells.get((x, z), 0) + 1
        boxes = [box(x * cs, z * cs, (x + 1) * cs, (z + 1) * cs) for (x, z), n in cells.items() if n >= 3]
        urban = unary_union(boxes).buffer(300).buffer(-220).intersection(region).buffer(0)
        urban = unary_union([p for p in polys_of(urban) if p.area > 1.5e6])
        seeds = [(ru, en, kk, x * 1000, z * 1000) for ru, en, kk, x, z in cfg['seeds']]
        vd = voronoi_diagram(shapely.MultiPoint([(x, z) for *_, x, z in seeds]), envelope=bb)
        for ru, en, kk, x, z in seeds:
            c = next((c for c in vd.geoms if c.contains(Point(x, z))), None)
            if c is None:
                continue
            gg = c.intersection(urban).buffer(0)
            gg = unary_union([p for p in polys_of(gg) if p.area > 3e5])
            if gg.area > 1e6:
                dists.append({'nm': {'name': ru, 'ru': ru, 'en': en, 'kk': kk}, 'g': gg})
        log('zones', [(d['nm']['ru'], round(d['g'].area / 1e6, 1)) for d in dists])
    for d in dists:
        d['label'] = short(d['nm']['ru'])
        d['kk'] = short_kk(d['nm']['kk'] or d['nm']['name'])
    dists.sort(key=lambda d: (round(-d['g'].centroid.y / 3000), d['g'].centroid.x))

    # ---------- roads, rails ----------
    sg = load('segment', ['geometry', 'subtype', 'class', 'subclass', 'road_flags', 'rail_flags', 'names'])
    sgeo = geoms(sg)
    srows = sg.select(['subtype', 'class', 'subclass', 'road_flags', 'rail_flags']).to_pylist()
    clip = region.buffer(400).intersection(bb)
    pclip = shapely.prepared.prep(clip)
    road_rec, rails, road_len = {}, [], []
    for g, r in zip(sgeo, srows):
        if g is None or g.is_empty:
            continue
        if r['subtype'] == 'road':
            c = ROADC.get(r['class'])
            if c is None or r['subclass'] in ('driveway', 'parking_aisle', 'sidewalk', 'crosswalk'):
                continue
            if r['subclass'] == 'link' and c < 4:
                c = min(c + 1, 3)
            if flags_has(r['road_flags'], 'is_tunnel') or flags_has(r['road_flags'], 'is_under_construction'):
                continue
            if not pclip.intersects(g):
                continue
            for l in lines_of(g.intersection(clip)):
                l = l.simplify(0.8)
                enc = line_ints(l.coords)
                if enc:
                    road_rec.setdefault(c, []).extend(enc)
                    road_len.append((c, l))
        elif r['subtype'] == 'rail':
            if r['class'] not in ('standard_gauge', 'narrow_gauge', 'tram', 'light_rail'):
                continue
            if flags_has(r['rail_flags'], 'is_tunnel') or not pclip.intersects(g):
                continue
            for l in lines_of(g.intersection(clip)):
                enc = line_ints(l.simplify(1.0).coords)
                if enc:
                    rails.extend([0 if r['class'] in ('standard_gauge', 'narrow_gauge') else 1] + enc)
    log('roads', len(road_len), 'km', round(sum(l.length for _, l in road_len) / 1000))

    # ---------- water, green, industrial ----------
    wt = load('water', ['geometry', 'subtype', 'class', 'is_intermittent'])
    wgeo = geoms(wt)
    wrows = wt.select(['subtype', 'class', 'is_intermittent']).to_pylist()
    water, wways = [], []
    for g, r in zip(wgeo, wrows):
        if g is None or g.is_empty or not pclip.intersects(g):
            continue
        if g.geom_type in ('Polygon', 'MultiPolygon'):
            if r['class'] in ('wastewater',):
                continue
            for p in polys_of(g.intersection(clip).buffer(0)):
                if p.area < 60:
                    continue
                for pp in polys_of(p.simplify(1.2, preserve_topology=True)):
                    enc = poly_ints(pp, holes=True, min_hole=200.0)
                    if enc:
                        water.append((pp, enc))
        elif g.geom_type in ('LineString', 'MultiLineString'):
            w = {'river': 22.0, 'canal': 8.0, 'stream': 3.5}.get(r['class'])
            if w is None:
                continue
            for l in lines_of(g.intersection(clip)):
                enc = line_ints(l.simplify(1.5).coords)
                if enc:
                    wways.extend([int(w)] + enc)
    lnd = load('land', ['geometry', 'subtype', 'class'])
    green, trees = [], []
    for tbl in (lu, lnd):
        gg = geoms(tbl)
        rr = tbl.select(['subtype', 'class']).to_pylist()
        for g, r in zip(gg, rr):
            if g is None or g.is_empty:
                continue
            key = (r['subtype'], r['class'])
            if g.geom_type == 'Point':
                if key == ('tree', 'tree') and pclip.contains(g):
                    trees.append((g.x, g.y))
                continue
            if g.geom_type in ('LineString', 'MultiLineString'):
                if key == ('tree', 'tree_row'):
                    for l in lines_of(g.intersection(clip)):
                        L = l.length
                        for k in range(int(L / 9) + 1):
                            p = l.interpolate(min(L, k * 9))
                            trees.append((p.x, p.y))
                continue
            kind = 'park' if key in PARK else 'wood' if key in WOOD else 'grass' if key in GRASS else None
            if not kind or not pclip.intersects(g):
                continue
            for p in polys_of(g.intersection(clip).buffer(0)):
                if p.area < 120:
                    continue
                for pp in polys_of(p.simplify(1.5, preserve_topology=True)):
                    enc = poly_ints(pp, holes=True, min_hole=150.0)
                    if enc:
                        green.append((kind, pp, enc))
    ind = []
    for g, r in zip(lug, lur):
        if r['class'] == 'industrial' and g is not None and g.geom_type in ('Polygon', 'MultiPolygon') and pclip.intersects(g):
            for p in polys_of(g.intersection(clip).buffer(0)):
                if p.area > 2000:
                    enc = poly_ints(p.simplify(3.0, preserve_topology=True), holes=False)
                    if enc:
                        ind.append((p, enc))
    log('water', len(water), 'rivers', len(wways), 'green', len(green), 'trees', len(trees), 'industrial', len(ind))

    # ---------- stops ----------
    it = load('infra', ['geometry', 'subtype', 'class'])
    igeo = geoms(it)
    irows = it.select(['subtype', 'class']).to_pylist()
    stops = []
    for g, r in zip(igeo, irows):
        if r['subtype'] == 'transit' and r['class'] in ('bus_stop', 'stop_position', 'platform', 'bus_station', 'tram_stop') and g is not None:
            c = g if g.geom_type == 'Point' else g.centroid
            if pclip.contains(c):
                stops.append((c.x, c.y))
    # de-duplicate within 30 m
    ded, seen = [], set()
    for x, z in stops:
        k = (int(x // 30), int(z // 30))
        if k in seen:
            continue
        seen.add(k); ded.append((x, z))
    stops = ded
    log('stops', len(stops))

    # ---------- satellite & terrain sampling ----------
    sat = json.load(open(os.path.join(DATA, 'sat.json'))).get(CID)
    lstg = ndvig = None
    if sat:
        im = np.array(Image.open(os.path.join(DATA, f'{CID}_sat.png')).convert('RGB')).astype(float)
        lo, hi = sat['lst']
        lstg = np.where(im[..., 2] > 0, lo + (im[..., 0] - 1) / 254 * (hi - lo), np.nan)
        ndvig = np.where(im[..., 1] > 0, -0.2 + (im[..., 1] - 1) / 254 * 1.1, np.nan)
        sn, scell, shalf = sat['n'], sat['cell'], sat['half']
        sx = -shalf + scell * (np.arange(sn) + 0.5)
        SX, SZ = np.meshgrid(sx, sx)
    dem = json.load(open(os.path.join(DATA, 'dem.json'))).get(CID)
    demg = None
    if dem:
        im = np.array(Image.open(os.path.join(DATA, f'{CID}_dem.png')).convert('RGB')).astype(float)
        demg = dem['min'] + (im[..., 0] * 256 + im[..., 1]) / 10
        dn_, dcell, dhalf = dem['n'], dem['cell'], dem['half']
        dx = -dhalf + dcell * (np.arange(dn_) + 0.5)
        DX, DZ = np.meshgrid(dx, dx)
        inreg = shapely.contains_xy(region, DX, DZ)
        base = float(np.median(demg[inreg])) if inreg.any() else float(demg[dn_ // 2, dn_ // 2])
        log('terrain base', round(base, 1), 'range in city', round(float(demg[inreg].min()), 0), round(float(demg[inreg].max()), 0))
    else:
        base = 0.0
    # city-wide satellite means (inside region)
    city_sat = {}
    if sat:
        inr = shapely.contains_xy(region, SX, SZ)
        city_sat = {'lst': round(float(np.nanmean(lstg[inr])), 2), 'veg': round(float(100 * np.nanmean((ndvig[inr] > 0.4).astype(float))), 1)}

    # ---------- metrics per district ----------
    green_u = unary_union([p for _, p, _ in green]).buffer(0) if green else Polygon()
    water_u = unary_union([p for p, _ in water]).buffer(0) if water else Polygon()
    ind_u = unary_union([p for p, _ in ind]).buffer(0) if ind else Polygon()
    stops_u = unary_union([Point(x, z).buffer(400, 8) for x, z in stops]) if stops else Polygon()
    is_house = np.array([(c in HOUSE) or (c in ('', 'residential') and 40 <= a <= 320 and hh <= 7.5) for c, a, hh in zip(CL, A, h)])
    is_small = np.array([c in SMALL for c in CL]) | (A < 25)
    is_res = is_house | np.array([c in ('apartments', 'residential', 'dormitory') for c in CL]) | ((CL == '') & (A >= 40) & (ctx != 2))
    in_stop = shapely.contains_xy(stops_u, cx, cz) if stops else np.zeros(len(cx), bool)
    def on_grid(g, axis, cell):
        """the part of a square raster under g: its rows, its columns, and which of the cells lie inside"""
        x0, z0, x1, z1 = g.bounds
        c0, c1 = (max(0, int((v - axis[0]) / cell) - 1) for v in (x0, x1 + 3 * cell))
        r0, r1 = (max(0, int((v - axis[0]) / cell) - 1) for v in (z0, z1 + 3 * cell))
        xs, zs = np.meshgrid(axis[c0:c1], axis[r0:r1])
        return slice(r0, r1), slice(c0, c1), shapely.contains_xy(g, xs, zs)

    def figures(g, streets=True):
        """every figure of one piece of the city: a district or the circle around a microdistrict"""
        Ar = g.area
        pg = shapely.prepared.prep(g)
        ins = shapely.contains_xy(g, cx, cz)
        fa = A[ins].sum()
        m = {
            'area': round(Ar / 1e6, 2),
            'parks': round(100 * green_u.intersection(g).area / Ar, 1),
            'water': round(100 * water_u.intersection(g).area / Ar, 1),
            'built': round(100 * fa / Ar, 1),
            'far': round(float((A[ins] * lv[ins]).sum() / Ar), 3),
            'priv': round(float(100 * A[ins & is_house].sum() / max(A[ins & is_res].sum(), 1)), 1),
            'ind': round(100 * ind_u.intersection(g).area / Ar, 1),
            'stops': int(sum(1 for x, z in stops if pg.contains(Point(x, z)))),
            'cover': round(float(100 * A[ins & in_stop & ~is_small].sum() / max(A[ins & ~is_small].sum(), 1)), 1),
            'roads': round(sum(l.intersection(g).length for c, l in road_len if c <= 5 and pg.intersects(l)) / 1000 / (Ar / 1e6), 2) if streets else 0,
            'nb': int(ins.sum()), 'hmean': round(float(h[ins].mean()), 1) if ins.any() else 0.0, 'tall': int((h[ins] >= 30).sum()),
        }
        if sat:
            r, c, inm = on_grid(g, sx, scell)
            nd = ndvig[r, c][inm]
            m['lst'] = round(float(np.nanmean(lstg[r, c][inm])), 2)
            m['veg'] = round(float(100 * np.nanmean((nd > 0.4).astype(float))), 1)
            m['ndvi'] = round(float(np.nanmean(nd)), 3)
        if demg is not None:
            r, c, ind_ = on_grid(g, dx, dcell)
            m['elev'] = round(float(demg[r, c][ind_].mean()), 0) if ind_.any() else None
        return m

    for d in dists:
        d['m'] = figures(d['g'])
    log('metrics', [(d['label'], d['m'].get('veg'), d['m'].get('lst'), d['m']['built'], d['m']['priv'], d['m']['cover']) for d in dists])

    # ---------- microdistricts: the figures of a circle of 600 m around each (a working file for catalog.py) ----------
    near = region.buffer(300)
    out = []
    for ru, en, kk, x, z in named_places(near, dists, dg, drows):
        g = Point(x, z).buffer(600, 16).intersection(near)
        di, away = min(((i, d['g'].distance(Point(x, z))) for i, d in enumerate(dists)), key=lambda t: t[1])
        m = figures(g, streets=False)
        if m['nb'] >= 12:   # an empty field with a name tells nothing
            out.append([ru, en, kk, round(x), round(z), di if away < 1500 else -1, m])
    json.dump(out, open(os.path.join(OVT, f'{CID}_places.json'), 'w'), ensure_ascii=False)
    log('microdistricts', len(out))

    # ---------- write ----------
    minx, minz, maxx, maxz = clip.bounds
    meta = {'v': 3, 'id': CID, 'lat': cfg['lat'], 'lon': cfg['lon'], 'u': U, 'tile': TILE, 'bbox': [int(minx / U), int(minz / U), int(maxx / U), int(maxz / U)],
            'kx': P.kx, 'kz': P.kz, 'az': cfg['az'], 'base': round(base, 1), 'dmode': cfg['mode'],
            'counts': {'buildings': int(len(bg)), 'roads_km': round(sum(l.length for _, l in road_len) / 1000), 'stops': len(stops), 'green_polys': len(green), 'water_polys': len(water), 'trees': len(trees)},
            'src': 'Overture Maps 2026-12-16 (OpenStreetMap and others)', 'sat': {'dates': sat['dates'], 'city': city_sat} if sat else None}
    lines = [['meta', meta]]
    lines.append(['region', [e for e in (poly_ints(p.simplify(10), holes=False) for p in polys_of(region)) if e]])
    for i, d in enumerate(dists):
        rings = [poly_ints(p.simplify(6, preserve_topology=True), holes=True, min_hole=2e5) for p in polys_of(d['g']) if p.area > 5e4]
        c = d['g'].representative_point()
        lines.append(['dist', i, d['nm']['ru'], d['nm']['en'], d['label'], [int(c.x / U), int(c.y / U)], d['m'], [r for r in rings if r], d['kk']])
    for c in sorted(road_rec):
        lines.append(['road', c, road_rec[c]])
    if rails:
        lines.append(['rail', rails])
    if wways:
        lines.append(['river', wways])
    if water:
        lines.append(['water', [v for _, e in water for v in e]])
    for kind in ('park', 'wood', 'grass'):
        arr = [v for k, _, e in green if k == kind for v in e]
        if arr:
            lines.append(['green', kind, arr])
    if ind:
        lines.append(['ind', [v for _, e in ind for v in e]])
    def pts(L):
        out, px, pz = [], 0, 0
        for x, z in L:
            a, b = int(round(x / U)), int(round(z / U))
            out += [a - px, b - pz]
            px, pz = a, b
        return out
    if stops:
        lines.append(['stops', pts(stops)])
    if trees:
        lines.append(['trees', pts(trees[:60000])])
    for key in sorted(set(out_bld) | set(out_box)):
        if key in out_bld:
            lines.append(['bld', key[0], key[1], out_bld[key]])
        if key in out_box:
            lines.append(['box', key[0], key[1], out_box[key]])
    path = os.path.join(DATA, f'{CID}.json')
    with open(path, 'w') as f:
        f.write('[\n' + ',\n'.join(json.dumps(l, ensure_ascii=False, separators=(',', ':')) for l in lines) + '\n]\n')
    log('wrote', path, f'{os.path.getsize(path) / 1e6:.2f} MB')


if __name__ == '__main__':
    CID = sys.argv[1]
    OVT = sys.argv[2] if len(sys.argv) > 2 else 'ovt'
    DATA = sys.argv[3] if len(sys.argv) > 3 else '../data'
    T0 = time.time()
    P = None
    main()
