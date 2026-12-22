"""Rebuild the timber in grove.bin at the detail a player standing next to it sees.

    python3 -I tools/offline/wood.py <simplify.mjs> <work dir> <out dir>

<work dir> holds the .mesh and .near files that grove.py left behind and
<out dir> its grove.bin and grove.json. The leaf clusters are kept.

Seams are welded and their normals averaged, so a trunk is one closed skin.
The foot of the trunk is enlarged before the simplifier measures its errors,
which spends most triangles where the camera can stand, and the open bottom
is carried on into the ground. Bark is mapped by position, without a layout.
"""
import importlib.util
import json
import pathlib
import subprocess
import sys

import numpy as np

spec = importlib.util.spec_from_file_location('grove', pathlib.Path(__file__).with_name('grove.py'))
grove = importlib.util.module_from_spec(spec)
spec.loader.exec_module(grove)

TARGET = {'pine-a': 9000, 'pine-b': 9000, 'pine-c': 9000, 'cypress-a': 14000, 'cypress-b': 9000, 'oak': 14000, 'cypress-c': 11000, 'scrub': 7000}
DEPTH = .07
# Young trees grown to full height by the game would stand on barrels.
SLIM = {'oak': .6, 'cypress-c': .74}


def weld(p, n, t):
    """One vertex per place. Drops triangles that collapse."""
    used, index = np.unique(t, return_inverse=True)
    q = p[used]
    _, first, same = np.unique((q*3e4).round().astype(np.int64), axis=0, return_index=True, return_inverse=True)
    same = same.reshape(-1)
    total = np.zeros((len(first), 3))
    np.add.at(total, same, n[used])
    t = same[index.reshape(-1, 3)]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 2] != t[:, 0])]
    return q[first], total/np.maximum(np.linalg.norm(total, axis=1, keepdims=True), 1e-6), t


def largest_pieces(p, t, least):
    """Drop scraps that float free: loose bark, single twigs."""
    parent = np.arange(len(p))
    for _ in range(200):
        low = parent[t].min(1)
        before = parent.copy()
        for k in range(3):
            np.minimum.at(parent, t[:, k], low)
        parent = parent[parent]
        if (before == parent).all():
            break
    label = parent[t[:, 0]]
    e = np.cross(p[t[:, 1]]-p[t[:, 0]], p[t[:, 2]]-p[t[:, 0]])
    area = np.zeros(len(p))
    np.add.at(area, label, .5*np.linalg.norm(e, axis=1))
    return t[area[label] > least]


def skirt(p, n, t):
    """Carry the open foot of the trunk on into the ground."""
    edges = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    known = {(int(a), int(b)) for a, b in edges}
    rim = [(a, b) for a, b in known if (b, a) not in known and p[a, 1] < .03 and p[b, 1] < .03]
    if not rim:
        return p, n, t
    ring = sorted({v for e in rim for v in e})
    at = {v: len(p)+i for i, v in enumerate(ring)}
    foot = p[ring].copy()
    foot[:, [0, 2]] *= 1.05
    foot[:, 1] = -DEPTH
    walls = [f for a, b in rim for f in ((b, a, at[a]), (b, at[a], at[b]))]
    return np.concatenate([p, foot]), np.concatenate([n, n[ring]]), np.concatenate([t, np.array(walls)])


def buried(p, n, t):
    """Height of the open rim, so that the roots can start below the turf."""
    edges = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    known = {(int(a), int(b)) for a, b in edges}
    rim = [p[a, 1] for a, b in known if (b, a) not in known and p[a, 1] < .03 and p[b, 1] < .03]
    return float(np.clip(np.percentile(rim, 85)+.004, .012, .022)) if rim else 0.


def main(simplify, work, out):
    old = json.loads((out/'grove.json').read_text())
    data = (out/'grove.bin').read_bytes()
    blob, table = bytearray(), {}

    def put(a):
        while len(blob) % 4:
            blob.append(0)
        start = len(blob)
        blob.extend(a if isinstance(a, bytes) else a.tobytes())
        return start

    for name, entry in old.items():
        _, p, n, _, tri = grove.load(work/f'{name}.mesh')
        p, n, t = weld(p, n, tri[tri[:, 4] != 1][:, :3])
        before = len(t)
        t = largest_pieces(p, t, 6e-5)
        near = 1+2.6*np.clip(1-p[:, 1]/.34, 0, 1)**1.5
        warped = p*near[:, None]
        v = np.concatenate([warped, n, np.arange(len(p))[:, None], np.zeros((len(p), 1))], 1).astype(np.float32)
        v.tofile(work/'wood.v')
        t.astype(np.uint32).tofile(work/'wood.i')
        subprocess.run(['node', simplify, work/'wood.v', work/'wood.i', str(TARGET[name]), work/'wood.o', '.03'], check=True)
        raw = np.fromfile(work/'wood.o', np.uint32)
        count = raw[0]
        ids = raw[2:2+8*count].view(np.float32).reshape(-1, 8)[:, 6].round().astype(int)
        t = raw[2+8*count:].reshape(-1, 3).astype(np.int64)
        q = p[ids].copy()
        if name in SLIM:
            heart = q[q[:, 1] < .06][:, [0, 2]].mean(0)
            rise = np.clip((q[:, 1:2]-.08)/.24, 0, 1)
            girth = SLIM[name]+(1-SLIM[name])*rise*rise*(3-2*rise)
            q[:, [0, 2]] = heart+(q[:, [0, 2]]-heart)*girth
        sunk = buried(q, None, t)
        q[:, 1] -= sunk
        q, m, t = skirt(q, n[ids], t)
        used, t = np.unique(t, return_inverse=True)
        q, m, t = q[used], m[used], t.reshape(-1, 3)
        table[name] = {
            'height': entry['height'], 'bark': entry['bark'], 'clusters': entry['clusters'],
            'cluster': put(data[entry['cluster']:entry['cluster']+entry['clusters']*24]),
            'vertices': len(q), 'position': put((np.clip(q/1.2, -1, 1)*32767).round().astype(np.int16)),
            'normal': put((np.clip(np.concatenate([m, np.zeros((len(m), 1))], 1), -1, 1)*127).round().astype(np.int8)),
            'triangles': len(t), 'index': put(t.astype(np.uint16)),
        }
        low = q[t].mean(1)[:, 1] < .15
        print(name, before, '->', len(t), 'verts', len(q), 'low', int(low.sum()), 'sunk', round(sunk, 4), flush=True)
    (out/'grove.bin').write_bytes(blob)
    (out/'grove.json').write_text(json.dumps(table, separators=(',', ':')))
    print(len(blob))


if __name__ == '__main__':
    main(*[pathlib.Path(a) for a in sys.argv[1:4]])
