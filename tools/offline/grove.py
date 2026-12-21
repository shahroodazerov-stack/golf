"""Reduce scanned trees to wood plus leaf clusters for the nearest trees.

    python3 -I tools/offline/grove.py <models dir> <sprigs> <simplify.mjs> <work dir> <out dir>

<sprigs> is tools/offline/sprigs.c compiled with gcc -O3 -lm. simplify.mjs is
tools/offline/simplify.mjs, run where the meshoptimizer package is installed.
Writes grove.bin, grove.json and sprigs-{albedo,normal}.webp.
"""
import importlib.util
import json
import pathlib
import subprocess
import sys

import numpy as np
from PIL import Image

spec = importlib.util.spec_from_file_location('trees', pathlib.Path(__file__).with_name('trees.py'))
trees = importlib.util.module_from_spec(spec)
spec.loader.exec_module(trees)

TILE = 256
CELL = {'pine-a': .034, 'pine-b': .042, 'pine-c': .037, 'cypress-a': .047, 'cypress-b': .058, 'oak': .058, 'cypress-c': .055, 'scrub': .075}
WOOD = {'pine-a': 2600, 'pine-b': 2600, 'pine-c': 2600, 'cypress-a': 5200, 'cypress-b': 3600, 'oak': 5200, 'cypress-c': 4200, 'scrub': 2600}


def load(path):
    with open(path, 'rb') as f:
        nv, nt, nx = np.fromfile(f, np.int32, 3)
        sizes = []
        for _ in range(nx):
            w, h = np.fromfile(f, np.int32, 2)
            sizes.append(np.fromfile(f, np.uint8, 4*w*h).reshape(h, w, 4))
        p = np.fromfile(f, np.float32, 3*nv).reshape(-1, 3)
        n = np.fromfile(f, np.float32, 3*nv).reshape(-1, 3)
        uv = np.fromfile(f, np.float32, 2*nv).reshape(-1, 2)
        t = np.fromfile(f, np.int32, 5*nt).reshape(-1, 5)
    return sizes, p, n, uv, t


def timber(path, simplify, work, target, unit):
    textures, p, n, uv, tri = load(path)
    tri = tri[tri[:, 4] != 1]
    parts, colors = [], []
    out = np.empty_like(uv)
    for k in np.unique(tri[:, 3]):
        t = tri[tri[:, 3] == k, :3]
        e = p[t[:, 1]]-p[t[:, 0]]
        d = uv[t[:, 1]]-uv[t[:, 0]]
        scale = np.linalg.norm(e, axis=1).sum()*unit/max(1e-6, np.linalg.norm(d, axis=1).sum())
        ids = np.unique(t)
        out[ids] = uv[ids]*scale/.75
        c = (textures[k][..., :3].astype(np.float32)/255)**2
        colors.append((len(t), c.reshape(-1, 3).mean(0)))
        parts.append(t)
    t = np.concatenate(parts)
    used, index = np.unique(t, return_inverse=True)
    np.concatenate([p[used], n[used], out[used]], 1).astype(np.float32).tofile(work/'wood.v')
    index.reshape(-1).astype(np.uint32).tofile(work/'wood.i')
    subprocess.run(['node', simplify, work/'wood.v', work/'wood.i', str(target), work/'wood.o'], check=True)
    raw = np.fromfile(work/'wood.o', np.uint32)
    count, tris = raw[:2]
    verts = raw[2:2+8*count].view(np.float32).reshape(-1, 8)
    weight = sum(c[0] for c in colors)
    return verts, raw[2+8*count:].reshape(-1, 3), sum(c[0]*c[1] for c in colors)/weight


def main(models, sprigs, simplify, work, out):
    blob, table, albedo, normal = bytearray(), {}, [], []
    for name, (model, mesh, foliage, tint, wood, extinction) in trees.SPECIES.items():
        path = work/f'{name}.mesh'
        if not path.exists():
            height, unit = trees.assemble(models/model, mesh, foliage, tint, wood, path)
            (work/f'{name}.near').write_text(json.dumps([float(height), float(unit)]))
        height, unit = json.loads((work/f'{name}.near').read_text())
        raw = work/f'{name}.sprigs'
        subprocess.run([sprigs, path, raw, str(CELL[name]), str(TILE), str(extinction)], check=True)
        with open(raw, 'rb') as f:
            count = int(np.fromfile(f, np.int32, 1)[0])
            c = np.fromfile(f, np.float32, 12*count).reshape(-1, 12)
            pictures = np.fromfile(f, np.float32).reshape(4, TILE, TILE, 8)
        verts, tris, bark = timber(path, simplify, work, WOOD[name], unit)
        # Nine shorts per cluster: position, radius, visibility, picture.
        # Three more for the outward normal.
        q = np.concatenate([c[:, :4], c[:, 4:8]*.5, c[:, 8:11], c[:, 11:]/8], 1)
        def put(a):
            while len(blob) % 4:
                blob.append(0)
            start = len(blob)
            blob.extend(a.tobytes())
            return start
        table[name] = {
            'height': round(height/unit, 4), 'bark': [round(float(x), 4) for x in bark],
            'clusters': count, 'cluster': put((np.clip(q, -1, 1)*32767).astype(np.int16)),
            'vertices': len(verts), 'position': put((np.clip(verts[:, :3]/1.2, -1, 1)*32767).astype(np.int16)),
            'normal': put((np.clip(np.concatenate([verts[:, 3:6], np.zeros((len(verts), 1))], 1), -1, 1)*127).astype(np.int8)),
            'uv': put(np.clip(verts[:, 6:8], -4000, 4000).astype(np.float16)), 'triangles': len(tris), 'index': put(tris.astype(np.uint16)),
        }
        print(name, count, len(verts), len(tris), bark.round(3), flush=True)
        row, bumps = [], []
        for g in pictures:
            a = g[..., 3]
            row.append(np.concatenate([trees.encode(trees.spread(g[..., :3], a, 16)), a[..., None]], 2))
            m = trees.spread(g[..., 4:8], a, 16)
            bumps.append(np.concatenate([m[..., :3]*.5+.5, m[..., 3:]*.5+.5], 2)[..., [0, 1, 3]])
        albedo.append(np.concatenate(row, 1))
        normal.append(np.concatenate(bumps, 1))
    pack = lambda x: Image.fromarray((np.clip(np.concatenate(x, 0), 0, 1)*255+.5).astype(np.uint8))
    pack(albedo).save(out/'sprigs-albedo.webp', quality=80, alpha_quality=80, method=6, exact=True)
    pack(normal).save(out/'sprigs-normal.webp', quality=80, method=6)
    (out/'grove.bin').write_bytes(blob)
    (out/'grove.json').write_text(json.dumps(table, separators=(',', ':')))
    print({p.name: p.stat().st_size for p in out.glob('*') if p.name.startswith(('grove', 'sprigs'))})


if __name__ == '__main__':
    main(*[pathlib.Path(a) for a in sys.argv[1:6]])
