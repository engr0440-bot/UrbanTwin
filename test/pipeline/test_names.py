"""Street names for search: one file per city, small enough to download on a phone, in the city's metre frame."""
import gzip, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CITIES = ['astana', 'almaty', 'shymkent', 'karaganda', 'aktobe', 'atyrau', 'oskemen']
FAILS = []


def check(cond, msg):
    print(('PASS ' if cond else 'FAIL ') + msg, flush=True)
    if not cond:
        FAILS.append(msg)


def city_bbox(c):
    meta = json.load(open(os.path.join(ROOT, 'data', c + '.json')))[0][1]
    u, b = meta['u'], meta['bbox']
    return [b[0] * u, b[1] * u, b[2] * u, b[3] * u]


def inside(s, bb):
    return s[0] >= bb[0] - 1 and s[1] >= bb[1] - 1 and s[2] <= bb[2] + 1 and s[3] <= bb[3] + 1


for c in CITIES:
    p = os.path.join(ROOT, 'data', c + '_names.json')
    if not os.path.exists(p):
        check(False, f'{c}: {p} exists'); continue
    raw = open(p, 'rb').read()
    gz = len(gzip.compress(raw, 9))
    check(gz <= 150 * 1024, f'{c}: {gz / 1024:.0f} KB compressed (≤ 150), {len(raw) / 1024:.0f} KB raw')
    j = json.loads(raw)
    check(j.get('v') == 1 and len(j['streets']) > 50, f"{c}: {len(j.get('streets', []))} streets")
    bb = city_bbox(c)
    check(all(inside(s[3], bb) for s in j['streets']), f'{c}: street boxes inside the city frame')
    check(all(isinstance(s[4], list) and all(len(part) >= 4 and len(part) % 2 == 0 for part in s[4]) for s in j['streets']), f'{c}: every street has line parts')
al = json.load(open(os.path.join(ROOT, 'data', 'almaty_names.json')))
check(any('Абая' in s[0] for s in al['streets']), 'Almaty has Abay avenue in Russian')
check(any('Абай' in s[2] for s in al['streets']), 'Almaty has Abay avenue in Kazakh')
print(f'{len(FAILS)} failed' if FAILS else 'all passed')
sys.exit(1 if FAILS else 0)
