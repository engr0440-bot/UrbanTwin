"""The list of cities the whole pipeline works from: one centre for every oblast of Kazakhstan, names in three languages, zones that make sense,
and the city files of the app that were built from it."""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'pipeline'))
from cities import CITIES, LATLON, pick
FAILS = []


def check(cond, msg):
    print(('PASS ' if cond else 'FAIL ') + msg, flush=True)
    if not cond:
        FAILS.append(msg)


OBLASTS = {'10', '11', '15', '19', '23', '27', '31', '33', '35', '39', '43', '47', '55', '59', '61', '62', '63', '71', '75', '79'}
check(len(CITIES) == 20, f'20 cities: {len(CITIES)}')
check({c['ob'] for c in CITIES.values()} == OBLASTS, 'every oblast and every city of republican significance has its city')
check(all(len(c['n']) == 3 and all(c['n']) for c in CITIES.values()), 'city names in Russian, English and Kazakh')
check(all(40 < la < 56 and 46 < lo < 88 for la, lo in LATLON.values()), 'coordinates are in Kazakhstan')
check(pick('all') == list(CITIES) and pick('semey,oral') == ['semey', 'oral'], 'pick() reads city ids from the command line')
for cid, c in CITIES.items():
    seeds = c.get('seeds', [])
    if c['mode'] == 'admin':
        check(not seeds, f'{cid}: official districts, no zones of our own'); continue
    ok = len(seeds) >= 6 and all(len(t) == 5 and all(t[:3]) for t in seeds)
    check(ok, f'{cid}: {len(seeds)} zones with names in three languages')
    check(len({t[0] for t in seeds}) == len(seeds), f'{cid}: zone names are different')
    d = min(((a[3] - b[3]) ** 2 + (a[4] - b[4]) ** 2) ** .5 for i, a in enumerate(seeds) for b in seeds[:i])
    check(d > 0.8, f'{cid}: zone centres are apart ({d:.1f} km)')
for f in ('sat.py', 'dem.py', 'ovt_fetch.py', 'ovt_city.py', 'names.py'):
    s = open(os.path.join(ROOT, 'pipeline', f), encoding='utf-8').read()
    check('from cities import' in s and not re.search(r"'astana':\s*(\(|dict\()", s), f'{f}: takes the cities from the common list')

# ---------- the city files built from the list ----------
for cid, c in CITIES.items():
    p = os.path.join(ROOT, 'data', cid + '.json')
    if not os.path.exists(p):
        check(False, f'{cid}: data/{cid}.json exists'); continue
    recs = [json.loads(l.rstrip(',\n')) for l in open(p, encoding='utf-8') if l.startswith('["meta"') or l.startswith('["dist"')]
    meta, dists = recs[0][1], recs[1:]
    check(abs(meta['lat'] - c['lat']) < 1e-6 and abs(meta['lon'] - c['lon']) < 1e-6, f'{cid}: the same centre as in the list')
    check(all(len(d) > 8 and d[8] for d in dists), f'{cid}: every district has a Kazakh name')
    if c['mode'] == 'zones':
        check([d[2] for d in dists] and {d[2] for d in dists} <= {t[0] for t in c['seeds']}, f'{cid}: {len(dists)} of {len(c["seeds"])} zones on the map')
        check(len(dists) == len(c['seeds']), f'{cid}: no zone got lost: missing {sorted({t[0] for t in c["seeds"]} - {d[2] for d in dists})}')
print(f'{len(FAILS)} failed' if FAILS else 'all passed')
sys.exit(1 if FAILS else 0)
