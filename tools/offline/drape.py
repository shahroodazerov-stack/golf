"""Pack the maps written by drape.mjs into one grey sheet per garment.

    python3 -I tools/offline/drape.py <drape dir> <out dir>

Each row is one key pose. The four panels across are the change of the normal
along x, y and z in bind space, then the light that reaches into the folds.
"""
import json
import pathlib
import sys

import numpy as np
from PIL import Image

source, out = map(pathlib.Path, sys.argv[1:3])
index = {}
for part in ('polo', 'pants'):
    info = json.loads((source/f'{part}.json').read_text())
    n = info['size']
    rows = []
    for i in range(len(info['poses'])):
        data = np.fromfile(source/f'{part}-{i}.bin', np.float32).reshape(n, n, 4)[::-1]
        rows.append(np.concatenate([data[..., k]*.5+.5 for k in range(3)]+[data[..., 3]], 1))
    sheet = np.concatenate(rows, 0)
    path = out/f'drape-{part}.webp'
    Image.fromarray((sheet*255+.5).clip(0, 255).astype(np.uint8)).convert('RGB').save(path, quality=80, method=6)
    index[part] = info
    print(part, sheet.shape, path.stat().st_size//1024, 'KB')
(out/'drape.bin').write_bytes(b''.join((source/f'{p}-shape.bin').read_bytes() for p in index))
(out/'drape.json').write_text(json.dumps(index, separators=(',', ':')))
