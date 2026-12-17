#!/usr/bin/env python3
"""UrbanTwin: pull roads, buildings, water, land use, stops and boundaries for each city from Overture Maps
(release built on OpenStreetMap + other open sources) using parquet row-group statistics to read only what's needed."""
import sys, os, math, time, json
import pyarrow as pa, pyarrow.fs as pfs, pyarrow.parquet as pq, pyarrow.compute as pc
from concurrent.futures import ThreadPoolExecutor, as_completed

REL = 'overturemaps-us-west-2/release/2026-12-16.0/'
CITIES = {
    'astana': (51.1605, 71.4704), 'almaty': (43.2380, 76.8829), 'shymkent': (42.3155, 69.5869),
    'karaganda': (49.8028, 73.0876), 'aktobe': (50.2797, 57.2072), 'atyrau': (47.1067, 51.9036), 'oskemen': (49.9714, 82.6059)
}
HALF = 18500.0
TYPES = {
    'segment': ('theme=transportation/type=segment', ['id', 'geometry', 'subtype', 'class', 'subclass', 'names', 'road_flags', 'rail_flags', 'width_rules', 'bbox']),
    'building': ('theme=buildings/type=building', ['id', 'geometry', 'height', 'min_height', 'num_floors', 'min_floor', 'subtype', 'class', 'names', 'has_parts', 'is_underground', 'roof_shape', 'bbox']),
    'part': ('theme=buildings/type=building_part', ['id', 'geometry', 'height', 'min_height', 'num_floors', 'min_floor', 'building_id', 'is_underground', 'roof_shape', 'bbox']),
    'water': ('theme=base/type=water', ['id', 'geometry', 'subtype', 'class', 'names', 'is_intermittent', 'bbox']),
    'landuse': ('theme=base/type=land_use', ['id', 'geometry', 'subtype', 'class', 'names', 'bbox']),
    'land': ('theme=base/type=land', ['id', 'geometry', 'subtype', 'class', 'names', 'bbox']),
    'infra': ('theme=base/type=infrastructure', ['id', 'geometry', 'subtype', 'class', 'names', 'bbox']),
    'division_area': ('theme=divisions/type=division_area', ['id', 'geometry', 'subtype', 'admin_level', 'class', 'names', 'division_id', 'country', 'bbox']),
    'division': ('theme=divisions/type=division', ['id', 'geometry', 'subtype', 'admin_level', 'class', 'names', 'population', 'country', 'bbox']),
}


def proj(lat0):
    p = math.radians(lat0)
    return 111412.84 * math.cos(p) - 93.5 * math.cos(3 * p), 111132.954 - 559.822 * math.cos(2 * p) + 1.175 * math.cos(4 * p)


def city_bbox(cid, half=HALF):
    lat0, lon0 = CITIES[cid]
    kx, kz = proj(lat0)
    return (lon0 - half / kx, lat0 - half / kz, lon0 + half / kx, lat0 + half / kz)


def main():
    types = sys.argv[1].split(',') if len(sys.argv) > 1 else list(TYPES)
    out = sys.argv[2] if len(sys.argv) > 2 else 'ovt'
    os.makedirs(out, exist_ok=True)
    proxy = os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')  # optional, e.g. behind a corporate proxy
    s3 = pfs.S3FileSystem(anonymous=True, region='us-west-2', connect_timeout=20, request_timeout=60,
                          **({'proxy_options': proxy} if proxy else {}))
    boxes = {c: city_bbox(c, HALF * (2.2 if t_big else 1.0)) for c in CITIES for t_big in [False]}
    # divisions need a wider box (whole city boundary)
    wide = {c: city_bbox(c, 45000.0) for c in CITIES}
    for t in types:
        prefix, cols = TYPES[t]
        B = wide if t.startswith('division') else boxes
        t0 = time.time()
        files = [i.path for i in s3.get_file_info(pfs.FileSelector(REL + prefix + '/')) if i.path.endswith('.parquet')]
        acc = {c: [] for c in CITIES}
        stats = {'rg': 0, 'files': 0}

        def work(path):
            for attempt in range(4):
                try:
                    f = pq.ParquetFile(path, filesystem=s3)
                    md = f.metadata
                    ci = {md.schema.column(j).path: j for j in range(md.num_columns)}
                    hits = []
                    for rg in range(md.num_row_groups):
                        r = md.row_group(rg)
                        try:
                            xmin = r.column(ci['bbox.xmin']).statistics.min; xmax = r.column(ci['bbox.xmax']).statistics.max
                            ymin = r.column(ci['bbox.ymin']).statistics.min; ymax = r.column(ci['bbox.ymax']).statistics.max
                        except Exception:
                            xmin, ymin, xmax, ymax = -180, -90, 180, 90
                        cs = [c for c, (a, b, cc, d) in B.items() if xmin < cc and xmax > a and ymin < d and ymax > b]
                        if cs:
                            hits.append((rg, cs))
                    res = []
                    for rg, cs in hits:
                        tb = f.read_row_group(rg, columns=[c for c in cols if c in f.schema_arrow.names])
                        bb = tb.column('bbox')
                        bxmin, bxmax, bymin, bymax = (pc.struct_field(bb, k) for k in ('xmin', 'xmax', 'ymin', 'ymax'))
                        for c in cs:
                            a, b, cc, d = B[c]
                            m = pc.and_(pc.and_(pc.less(bxmin, cc), pc.greater(bxmax, a)), pc.and_(pc.less(bymin, d), pc.greater(bymax, b)))
                            sub = tb.filter(m)
                            if sub.num_rows:
                                res.append((c, sub))
                    return res, len(hits)
                except Exception as e:
                    if attempt == 3:
                        print('  fail', path.split('/')[-1], str(e)[:120], flush=True)
                        return [], 0
                    time.sleep(2 + attempt * 3)

        with ThreadPoolExecutor(12) as ex:
            futs = [ex.submit(work, p) for p in files]
            for k, fu in enumerate(as_completed(futs)):
                res, nh = fu.result()
                stats['rg'] += nh
                stats['files'] += 1
                for c, sub in res:
                    acc[c].append(sub.drop_columns(['bbox']) if 'bbox' in sub.column_names else sub)
                if (k + 1) % 32 == 0:
                    print(f'  {t}: {k + 1}/{len(files)} files, {stats["rg"]} row groups read, {time.time() - t0:.0f}s', flush=True)
        for c, parts in acc.items():
            if parts:
                tbl = pa.concat_tables(parts, promote_options='permissive')
                pq.write_table(tbl, os.path.join(out, f'{c}_{t}.parquet'), compression='zstd')
        print(f'{t}: done in {time.time() - t0:.0f}s; rows', {c: sum(p.num_rows for p in v) for c, v in acc.items()}, flush=True)


if __name__ == '__main__':
    main()
