"""Lossless WebP copies of the city rasters.

The app asks for data/<city>_sat.webp and _dem.webp first and falls back to the PNG,
so both stay in data/. Lossless WebP is about a quarter smaller than the PNG and decodes
to the same pixels: the terrain heights packed in the DEM's channels come back exactly.
Every file is decoded again here and compared with its PNG before it is kept.

    python pipeline/webp.py            # all cities
    python pipeline/webp.py almaty     # one city
"""
import glob
import os
import sys

import numpy as np
from PIL import Image

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')


def convert(png):
    out = png[:-4] + '.webp'
    src = Image.open(png).convert('RGB')
    src.save(out, 'WEBP', lossless=True, quality=100, method=6, exact=True)
    back = Image.open(out).convert('RGB')
    if back.size != src.size or not np.array_equal(np.asarray(back), np.asarray(src)):
        os.remove(out)
        raise SystemExit(f'{out}: decoded pixels differ from the PNG, not kept')
    a, b = os.path.getsize(png), os.path.getsize(out)
    print(f'{os.path.basename(out)}: {a:,} -> {b:,} bytes ({100 * (a - b) / a:.0f}% smaller)')
    return a, b


def main():
    cities = sys.argv[1:] or ['*']
    files = sorted(f for c in cities for k in ('sat', 'dem') for f in glob.glob(os.path.join(DATA, f'{c}_{k}.png')))
    if not files:
        raise SystemExit('no rasters found')
    tot = [sum(x) for x in zip(*(convert(f) for f in files))]
    print(f'total: {tot[0]:,} -> {tot[1]:,} bytes ({100 * (tot[0] - tot[1]) / tot[0]:.0f}% smaller)')


if __name__ == '__main__':
    main()
