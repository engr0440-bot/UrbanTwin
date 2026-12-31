"""UrbanTwin: names of neighbourhoods as people type them.

On the open map one and the same microdistrict is written in many ways («Микрорайон №10», «10-ый микрорайон», «16мкр.»,
«"Айсұлу" ТҮК»). tidy() gives one spelling in Russian, English and Kazakh, or None for what is not a neighbourhood
(squares, garden societies, transformer kiosks, a mapper's test). An empty English or Kazakh name means the map has
none: the app then writes the Russian one in Latin letters or shows it as it is.
"""
import re

KZ_LETTERS = 'әғқңөұүһі'
RU_OF = str.maketrans('әғқңөұүһіӘҒҚҢӨҰҮҺІ', 'агкноуухиАГКНОУУХИ')
LATIN_TWINS = str.maketrans('ABCEHKMOPTX', 'АВСЕНКМОРТХ')   # Latin letters that look like Cyrillic ones
EN_OF = str.maketrans('АБВГДЕЖЗ', 'ABVGDEZZ')
NOISE = re.compile(r'''учетн|учётн|уос\b|площад|алаңы|садов|саяжай|дачи$|дачн|промзон|промышленн\w+\s+(зон|район)|өнеркәсіп|пождеп|пожарн|резиденция|римско|приход|детская
    |^ст\s|^снт\s|^пк\s|^сот\s|\sст$|^тп-|^мост\s|остановка|орман\sшаруа|^\d+\s*км$|^№?\s*\d+$|\bltd\b|новостройк|awdan|тұрғын\sүй|^микрорайоны$|^шағын\sаудандар$
    |\d+/\d+|\bд\.\s*\d|,\s*\d|\bулица\b|\bул\.|көшесі|проспект|переулок|шоссе|тоқсан|переваловка|^гаи$|разъезд|корпус|^казарма$|госплем|станция|bek\sair|\w/\w|президент\sсарайы|^тпу$|язык$''', re.X)
CONSONANTS = re.compile(r'[бвгджзйклмнпрстфхцчшщ]{6,}')
MKR = r'(?:микрорайон[аы]?|мкр-н|мкрн?\.?|шағын\s*ауданы?|шағынауданы|ықшам\s*ауданы?)'
NUM = r'(\d+)\s*-?\s*(?:ый|ой|ий|й|ші|шы|я)?\s*-?\s*([а-яёa-z]{0,2})'


def up(s):
    return s[:1].upper() + s[1:]


def clean(s):
    s = re.sub(r'\s*\([^)]*\)\s*$', '', re.sub(r'[«»"“”„]', ' ', (s or '').replace('\u00a0', ' ')))
    s = re.sub(r'\s+', ' ', s.replace('–', '-')).strip(' .,;-')
    return re.sub(r'\s*-\s*', '-', s) if re.search(r'\w\s*-\s*\w', s) and ' - ' not in s else s


def letter(x):
    return x.upper().translate(LATIN_TWINS)


def body(s):
    """the name without «микрорайон», «массив» and the like → (kind, name or (number, letter))"""
    s = clean(s)
    low = s.lower()
    if not low:
        return '', ''
    m = re.fullmatch(rf'(?:{MKR}\s*)?№?\s*{NUM}\s*{MKR}?', low)
    if m and re.search(MKR, low):
        return 'mkr', (int(m[1]), letter(m[2]))
    m = re.fullmatch(rf'(?:квартал\s*)?№?\s*{NUM}\s*(?:квартал|орам[ы]?)?', low)
    if m and re.search(r'квартал|орам', low):
        return 'kv', (int(m[1]), letter(m[2]))
    if re.fullmatch(rf'новый\s+{MKR}', low):
        return 'name', 'Новый микрорайон'
    m = re.fullmatch(r'(?:жк|жилой комплекс)\s*,?\s*(.+)|(.+?)\s*,?\s+(?:жк|жилой комплекс|тұрғын үй кешені|тұк|түк)', low)
    if m:
        g = 1 if m[1] else 2
        return 'estate', up(s[m.start(g):m.end(g)].strip(' ,'))
    s = re.sub(rf'^(?:новый\s+)?{MKR}\s*|\s*{MKR}$', '', s, flags=re.I).strip()
    s = re.sub(r'^(?:жилой\s+массив|массив|район)\s+|\s+(?:массив|района)$', '', s, flags=re.I).strip()
    # «Мамыр 7-й», «Айнабулак 4-й», «Самал 2», «Дарын 1-й» → «Мамыр-7»
    s = re.sub(r'(?<=[а-яёәғқңөұүһіa-z])\s*[- ]\s*(\d+)(?:\s*-?\s*(?:ый|ой|ий|й|ші|шы))?$', r'-\1', s, flags=re.I)
    return 'name', up(s)


def en_letter(x):
    return x.translate(EN_OF)


LAT = dict(zip('абвгдеёзийклмнопрстуфхцыэ', ['a', 'b', 'v', 'g', 'd', 'e', 'yo', 'z', 'i', 'i', 'k', 'l', 'm', 'n', 'o', 'p', 'r', 's', 't', 'u', 'f', 'kh', 'ts', 'y', 'e']), ж='zh', ч='ch', ш='sh', щ='shch', ъ='', ь='', ю='yu', я='ya')


def latin(s):
    out = ''.join(LAT.get(c, c) for c in s.lower().translate(RU_OF))
    return re.sub(r'(^|[\s-])([a-z])', lambda m: m[1] + m[2].upper(), out)


def tidy(primary, ru='', en='', kk=''):
    raw = clean(ru or primary).lower()
    if len(raw) < 3 or NOISE.search(raw) or NOISE.search(clean(primary).lower()) or CONSONANTS.search(raw) or not re.search(r'[аеёиоуыэюяaeiouyәіөұү]|\d', raw):
        return None
    if re.search(r'\(.*(микрорайон|мкр|м-н|шағын)', (ru or primary).lower()):   # «улица такая-то (такой-то микрорайон)»
        return None
    kind, name = body(ru or primary)
    kz = any(c in KZ_LETTERS for c in primary.lower())
    if kind in ('mkr', 'kv'):
        n, l = name
        if kind == 'mkr':
            return f'{n}{l} микрорайон', f'Microdistrict {n}{en_letter(l)}', f'{n}{l} шағын аудан' + ('ы' if l else '')
        return f'{n}{l} квартал', f'Quarter {n}{en_letter(l)}', f'{n}{l} орам'
    if not name or len(name) < 3:
        return None
    k2 = kk or (primary if kz else '')
    if kind == 'estate':
        kn = body(k2)[1] if k2 else name
        latin_name = name if not re.search('[а-яё]', name.lower()) else latin(name)
        return f'ЖК «{name}»', f'{latin_name} estate', f'«{kn if isinstance(kn, str) else name}» ТҮК'
    kn = body(k2)[1] if k2 else ''
    kn = kn if isinstance(kn, str) else k2
    e = re.sub(r'\s*(şağyn\s+audan\w*|district|microdistrict|micro district|apartments|residential complex)\s*$', '', clean(en), flags=re.I).strip()
    if not re.search('[а-яёәғқңөұүһі]', name.lower()):   # a name in Latin letters is the same in every language
        return name, e or name, kn or name
    return name.translate(RU_OF), e, kn


def key(s):
    """the same for one name written in different ways"""
    return re.sub(r'[^0-9a-zа-я]', '', s.lower().translate(RU_OF).replace('ё', 'е'))


def merge(found, near=2500.0):
    """found: (ru, en, kk, x, z, rank); entries of one name closer than `near` metres become one, the lowest rank gives the point"""
    def same_as(ru):   # «4-й» beside «4 микрорайон» is the same place
        return re.sub(r'^(\d+)и?й$', r'\1микрорайон', key(ru))
    out = []
    for ru, en, kk, x, z, _ in sorted(found, key=lambda f: f[5]):
        same = next((o for o in out if same_as(o[0]) == same_as(ru) and ((o[3] - x) ** 2 + (o[4] - z) ** 2) ** .5 < near), None)
        if same:
            same[1] = same[1] or en
            same[2] = same[2] or kk
        else:
            out.append([ru, en, kk, x, z])
    return [tuple(o) for o in out]
