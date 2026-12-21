"""Bake scanned trees into relightable impostors.

    python3 -I tools/offline/trees.py <models dir> <baker> <work dir> <out dir>

<models dir>/<name>/ holds a Poly Haven glTF at 1K with its alpha map saved
as alpha.jpg. <baker> is tools/offline/trees.c compiled with
`gcc -O3 -march=native -fopenmp -o trees trees.c -lm`.

Every species becomes one row of eight views, 45 degrees apart:
trees-albedo.webp    colour of the lit leaf, coverage
trees-normal.webp    tree-space normal; alpha is depth towards the camera
trees-light.webp     mean sky visibility and its first directional band
"""
import json
import pathlib
import struct
import subprocess
import sys

import numpy as np
from PIL import Image

VIEWS, TILE = 8, 512
# name: model, mesh index, foliage materials, foliage albedo, wood albedo, extinction
SPECIES = {
    'pine-a': ('pine_tree_01', 0, {'pine_tree_01_twig'}, (.046, .066, .024), .85, .32),
    'pine-b': ('pine_tree_01', 1, {'pine_tree_01_twig'}, (.043, .064, .025), .85, .32),
    'pine-c': ('pine_tree_01', 2, {'pine_tree_01_twig'}, (.050, .069, .024), .85, .32),
    'cypress-a': ('jacaranda_tree', 0, {'jacaranda_tree_leaves'}, (.034, .053, .020), .9, .42),
    'cypress-b': ('tree_small_02', 0, {'tree_small_02_leaves'}, (.037, .056, .021), .9, .42),
    'oak': ('island_tree_01', 0, {'island_tree_01_leaves'}, (.055, .079, .027), .9, .42),
    'cypress-c': ('island_tree_02', 0, {'island_tree_02_leaves'}, (.040, .059, .022), .95, .42),
    'scrub': ('searsia_burchellii', 0, {'searsia_burchellii_leaves', 'searsia_burchellii_twigs'}, (.052, .072, .028), .9, .5),
}


def srgb(image):
    s = np.asarray(image.convert('RGB'), np.float32)/255
    return np.where(s <= .04045, s/12.92, ((s+.055)/1.055)**2.4)


def encode(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= .0031308, x*12.92, 1.055*x**(1/2.4)-.055)


class Model:
    def __init__(self, root):
        self.root = root
        self.g = json.load(open(root/f'{root.name}.gltf'))
        self.buffers = [np.fromfile(root/b['uri'], np.uint8) for b in self.g['buffers']]

    def read(self, index):
        a = self.g['accessors'][index]
        v = self.g['bufferViews'][a['bufferView']]
        kind = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a['componentType']]
        width = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        start = v.get('byteOffset', 0)+a.get('byteOffset', 0)
        stride = v.get('byteStride')
        raw = self.buffers[v['buffer']]
        if stride and stride != width*kind().nbytes:
            rows = np.lib.stride_tricks.as_strided(raw[start:], (a['count'], stride))
            return rows[:, :width*kind().nbytes].copy().view(kind).reshape(-1, width)
        return raw[start:start+a['count']*width*kind().nbytes].view(kind).reshape(-1, width)

    def image(self, material):
        t = material['pbrMetallicRoughness']['baseColorTexture']['index']
        t = self.g['textures'][t]
        i = t.get('source', t.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))
        return Image.open(self.root/self.g['images'][i]['uri'])


def assemble(root, mesh, foliage, tint, wood, path):
    m = Model(root)
    pos, nrm, uv, tri, textures = [], [], [], [], []
    base = 0
    for prim in m.g['meshes'][mesh]['primitives']:
        a = prim['attributes']
        p = m.read(a['POSITION'])
        material = m.g['materials'][prim['material']]
        leaf = material['name'] in foliage
        # Thin twigs are drawn with the leaves. Trunks and limbs are not.
        kind = 1 if leaf else 2 if 'branch' in material['name'] and 'dead' not in material['name'] else 0
        rgb = srgb(m.image(material))
        alpha = np.ones(rgb.shape[:2], np.float32)
        if leaf:
            alpha = np.asarray(Image.open(root/'alpha.jpg').convert('L').resize(rgb.shape[1::-1]), np.float32)/255
            mean = rgb[alpha > .5].mean(0)
            luma = (rgb @ np.array([.21, .72, .07], np.float32))/(mean @ np.array([.21, .72, .07]))
            hue = np.clip(rgb/np.maximum(rgb.sum(2, keepdims=True), 1e-4)/(mean/mean.sum()), .5, 1.8)
            rgb = np.array(tint, np.float32)*np.clip(luma, .2, 2.6)[..., None]**.8*hue**.6
        else:
            rgb = rgb*wood
        image = np.concatenate([np.sqrt(np.clip(rgb, 0, 1)), alpha[..., None]], 2)
        textures.append((image*255+.5).astype(np.uint8))
        index = m.read(prim['indices']).reshape(-1, 3).astype(np.int32)+base
        tri.append(np.concatenate([index, np.full((len(index), 1), len(textures)-1, np.int32), np.full((len(index), 1), kind, np.int32)], 1))
        pos.append(p)
        nrm.append(m.read(a['NORMAL']))
        uv.append(m.read(a['TEXCOORD_0']))
        base += len(p)
    p = np.concatenate(pos).astype(np.float32)
    low = p[:, 1] < p[:, 1].min()+.04*np.ptp(p[:, 1])
    foot = np.array([p[low, 0].mean(), max(0, p[:, 1].min()), p[low, 2].mean()])
    height = p[:, 1].max()-foot[1]
    # A broad crown fills the tile from side to side instead.
    unit = max(height, 2*np.hypot(p[:, 0]-foot[0], p[:, 2]-foot[2]).max()/1.1)
    p = ((p-foot)/unit).astype(np.float32)
    with open(path, 'wb') as f:
        tris = np.concatenate(tri)
        f.write(struct.pack('<3i', len(p), len(tris), len(textures)))
        for t in textures:
            f.write(struct.pack('<2i', t.shape[1], t.shape[0]))
            f.write(t.tobytes())
        for block, kind in ((p, np.float32), (np.concatenate(nrm), np.float32), (np.concatenate(uv), np.float32), (tris, np.int32)):
            f.write(block.astype(kind).tobytes())
    return height, unit


def spread(image, mask, steps=24):
    """Bleed colour outwards so that filtering never picks up the background."""
    image, known = image.copy(), mask > 0
    for _ in range(steps):
        total, count = np.zeros_like(image), np.zeros(mask.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            k = np.roll(known, (dy, dx), (0, 1))
            total += np.roll(image, (dy, dx), (0, 1))*k[..., None]
            count += k
        fresh = ~known & (count > 0)
        image[fresh] = total[fresh]/count[fresh][..., None]
        known |= fresh
    image[~known] = image[mask > 0].mean(0) if (mask > 0).any() else 0
    return image


def main(models, baker, work, out):
    rows = {'albedo': [], 'normal': [], 'light': []}
    table = {}
    for name, (model, mesh, foliage, tint, wood, extinction) in SPECIES.items():
        raw = work/f'{name}.raw'
        if not raw.exists():
            height, unit = assemble(models/model, mesh, foliage, tint, wood, work/'mesh.bin')
            subprocess.run([baker, work/'mesh.bin', raw, str(VIEWS), str(TILE), '7', str(extinction)], check=True, stderr=subprocess.DEVNULL)
            (work/f'{name}.json').write_text(json.dumps({'height': float(height), 'unit': float(unit)}))
        g = np.fromfile(raw, np.float32).reshape(VIEWS, TILE, TILE, 12)
        cover = g[..., 3]
        columns = np.where(cover.max((0, 1)) > .3)[0]
        table[name] = {**json.loads((work/f'{name}.json').read_text()),
                       'width': round(float((columns[-1]-columns[0])/TILE*1.12), 3), 'sky': round(float(g[..., 8][cover > .5].mean()), 3)}
        albedo, normal, light = [], [], []
        for v in g:
            a = v[..., 3]
            albedo.append(np.concatenate([encode(spread(v[..., :3], a)), a[..., None]], 2))
            half = lambda x: x.reshape(TILE//2, 2, TILE//2, 2, -1).mean((1, 3))
            n = half(spread(v[..., 4:8], a))
            n[..., :3] = n[..., :3]*.5+.5
            n[..., 3] = n[..., 3]*.8+.5
            normal.append(n)
            l = half(spread(v[..., 8:12], a))
            l[..., 1:] = l[..., 1:]*.4+.5
            light.append(l[..., [1, 2, 3, 0]])
        for key, value in (('albedo', albedo), ('normal', normal), ('light', light)):
            rows[key].append(np.concatenate(value, 1))
        print(name, table[name], flush=True)
    for key, quality in (('albedo', 82), ('normal', 86), ('light', 84)):
        image = Image.fromarray((np.clip(np.concatenate(rows[key], 0), 0, 1)*255+.5).astype(np.uint8), 'RGBA')
        path = out/f'trees-{key}.webp'
        image.save(path, quality=quality, alpha_quality=80 if key == 'albedo' else 60, method=6, exact=True)
        print(path.name, image.size, path.stat().st_size)
    print(json.dumps(table))


if __name__ == '__main__':
    main(pathlib.Path(sys.argv[1]), sys.argv[2], pathlib.Path(sys.argv[3]), pathlib.Path(sys.argv[4]))
