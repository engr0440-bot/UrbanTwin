"""The country catalogue of the app: data/kz.json (oblasts on a map, every district of the 20 cities with its figures) and
data/places.json (named microdistricts). It must say exactly what the city files say, and stay light."""
import gzip, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'pipeline'))
from cities import CITIES
DATA = os.path.join(ROOT, 'data')
FAILS = []


def check(cond, msg):
    print(('PASS ' if cond else 'FAIL ') + msg, flush=True)
    if not cond:
        FAILS.append(msg)


def need(name):
    p = os.path.join(DATA, name)
    if not os.path.exists(p):
        check(False, f'data/{name} exists'); print('1 failed'); sys.exit(1)
    raw = open(p, 'rb').read()
    return json.loads(raw), len(gzip.compress(raw, 9)) / 1024


kz, size = need('kz.json')
places, psize = need('places.json')
check(size <= 45, f'kz.json is light: {size:.0f} KB compressed')
check(psize <= 80, f'places.json is light: {psize:.0f} KB compressed')

# ---------- cities and districts: the same as in the city files ----------
cities = {c['id']: c for c in kz['cities']}
check(list(cities) == list(CITIES), 'the same 20 cities in the same order')
nd = 0
for cid, c in cities.items():
    recs = [json.loads(l.rstrip(',\n')) for l in open(os.path.join(DATA, cid + '.json'), encoding='utf-8') if l.startswith('["meta"') or l.startswith('["dist"')]
    meta, dists = recs[0][1], recs[1:]
    same = len(dists) == len(c['ds'])
    for d, r in zip(dists, c['ds']):
        ru, en, kk, label, cxz, vals = r
        same &= [ru, en, kk, label] == [d[2], d[3], d[8], d[4]] and cxz == [round(v * meta['u']) for v in d[5]]
        same &= all(d[6].get(k) == v for k, v in zip(kz['keys'], vals)) and set(d[6]) <= set(kz['keys'])
    nd += len(dists)
    want = (meta.get('sat') or {}).get('city') or {}
    check(same, f'{cid}: {len(dists)} districts, names, places and figures as in the city file')
    check(c['ob'] == CITIES[cid]['ob'] and c['lst'] == want.get('lst') and c['veg'] == want.get('veg'), f'{cid}: oblast and satellite means')
check(nd == sum(len(c['ds']) for c in kz['cities']) and nd > 170, f'{nd} districts in the country')

# ---------- microdistricts ----------
K = places['keys']
check(set(places['cities']) == set(CITIES) and sum(len(v) for v in places['cities'].values()) > 1200, f"{sum(len(v) for v in places['cities'].values())} microdistricts")
for cid, L in places['cities'].items():
    n = len(cities[cid]['ds'])
    ok = all(len(p) == 7 and p[0] and abs(p[3]) <= 18500 and abs(p[4]) <= 18500 and -1 <= p[5] < n and len(p[6]) == len(K) for p in L)
    v = [dict(zip(K, p[6])) for p in L]
    ok &= all(0 <= m[k] <= 100 for m in v for k in ('parks', 'water', 'built', 'priv', 'ind', 'cover')) and all(m['nb'] >= 12 for m in v)
    check(ok, f'{cid}: {len(L)} microdistricts, every one inside the city with its figures')
KNOWN = {'almaty': ['Аксай-4', 'Самал-2', 'Орбита-3', 'Калкаман', 'Шанырак-1', '10 микрорайон', 'Таугуль', 'Казахфильм'], 'astana': ['Чубары', 'Уркер', '4 микрорайон'], 'shymkent': ['Нурсат', 'Кайтпас-1', '18 микрорайон'],
         'aktau': ['7 микрорайон', '27 микрорайон', '32А микрорайон'], 'karaganda': ['Степной-1', 'Восток-3', '19 микрорайон'], 'aktobe': ['11 микрорайон', 'Болашак'], 'kostanay': ['Береке', '7 микрорайон'], 'oral': ['Кен Дала'],
         'semey': ['Карагайлы', '14 микрорайон'], 'taraz': ['Байтерек'], 'pavlodar': ['Достык'], 'atyrau': ['Авангард-3'], 'oskemen': ['Аблакетка'], 'kokshetau': ['Сарыарка'], 'petropavl': ['20 микрорайон'], 'kyzylorda': ['Акмечит'],
         'turkistan': ['Отырар'], 'zhezkazgan': ['Аварийный'], 'konaev': ['19 микрорайон', '5 микрорайон'], 'taldykorgan': ['Болашак']}
for cid, names in KNOWN.items():
    have = {p[0] for p in places['cities'][cid]}
    check(set(names) <= have, f'{cid}: well-known names are there, missing {sorted(set(names) - have)}')

# ---------- the map of the oblasts ----------
m = kz['map']
check({o[0] for o in m['obl']} == {c['ob'] for c in CITIES.values()} and all(all(o[1:4]) for o in m['obl']), 'every oblast is on the map, with its name in three languages')


def rings(d):
    out = []
    for part in d.split('Z'):
        n = [int(v) for v in re.findall(r'-?\d+', part)]
        if not n:
            continue
        x, y, pts = n[0], n[1], [(n[0], n[1])]
        for i in range(2, len(n), 2):
            x += n[i]; y += n[i + 1]
            pts.append((x, y))
        out.append(pts)
    return out


def inside(x, y, rs):
    hit = False
    for r in rs:
        for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1]):
            if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
                hit = not hit
    return hit


shape = {o[0]: rings(o[6]) for o in m['obl']}
box = [v for o in shape.values() for r in o for p in r for v in p]
check(min(box) >= 0 and max(p[0] for o in shape.values() for r in o for p in r) <= m['w'] and max(p[1] for o in shape.values() for r in o for p in r) <= m['h'], f"the map fits its box {m['w']} × {m['h']}")
for o in m['obl']:
    if o[0] in ('71', '75', '79'):
        continue
    check(inside(o[4], o[5], shape[o[0]]), f'{o[1]}: the label point is inside')
for cid, c in cities.items():
    x, y = c['at']
    if c['ob'] in ('71', '75', '79'):
        near = min(((p[0] - x) ** 2 + (p[1] - y) ** 2) ** .5 for r in shape[c['ob']] for p in r)
        check(near < 14, f'{cid}: the dot is on its own city ({near:.0f})')
    else:
        check(inside(x, y, shape[c['ob']]), f'{cid}: the dot lies in its oblast')
gap = min((((a['at'][0] - b['at'][0]) ** 2 + (a['at'][1] - b['at'][1]) ** 2) ** .5, a['id'], b['id']) for i, a in enumerate(kz['cities']) for b in kz['cities'][:i])
check(gap[0] > 14, f'dots of different cities do not merge: {gap}')
print(f'{len(FAILS)} failed' if FAILS else 'all passed')
sys.exit(1 if FAILS else 0)
