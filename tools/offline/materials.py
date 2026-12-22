"""Pack photoscanned materials as three grey panels: normal x, normal y, albedo.

Lossy WebP halves the resolution of colour, which ruins a normal map. Three
panels side by side keep every channel at full resolution. The renderer
rebuilds one RGBA texture per material with a full mip chain.

    python3 -I tools/offline/materials.py <source dir> <out dir>

The source dir holds <name>_albedo.jpg and <name>_normal.jpg (OpenGL, y up).
A <name>_ao.jpg darkens the cracks, which are narrower than the light map.
"""
import json
import pathlib
import sys

import numpy as np
from PIL import Image

SIZES = {'short': 1024, 'long': 1024, 'sand': 512, 'stone': 1024, 'crag': 1024, 'litter': 512, 'bark': 512,
         'pique': 512, 'twill': 512, 'leather': 512}
QUALITY = {'short': 66, 'long': 66, 'sand': 82, 'stone': 76, 'crag': 70, 'litter': 80, 'bark': 82,
           'pique': 80, 'twill': 78, 'leather': 82}


def linear(image):
    s = np.asarray(image.convert('RGB'), np.float32)/255
    return np.where(s <= .04045, s/12.92, ((s+.055)/1.055)**2.4)


def flatten(luma, cells=6):
    """Remove the broad variation, which repeats visibly over a fairway."""
    n = luma.shape[0]
    spectrum = np.fft.rfft2(np.log(luma+.004))
    fy = np.fft.fftfreq(n)[:, None]*n
    fx = np.fft.rfftfreq(n)[None]*n
    r = np.hypot(fx, fy)
    keep = np.clip((r-cells*.35)/(cells*.65), 0, 1)
    keep[0, 0] = 1
    return np.exp(np.fft.irfft2(spectrum*(.2+.8*keep), s=luma.shape))


def pack(name, source, out):
    n = SIZES[name]
    size = (n, n)
    albedo = linear(Image.open(source/f'{name}_albedo.jpg').resize(size, Image.LANCZOS))
    luma = flatten(albedo @ np.array([.2126, .7152, .0722], np.float32))
    if (source/f'{name}_ao.jpg').exists():
        ao = np.asarray(Image.open(source/f'{name}_ao.jpg').convert('L').resize(size, Image.LANCZOS), np.float32)/255
        luma = luma*ao**.6
    ratio = luma/luma.mean()
    normal = np.asarray(Image.open(source/f'{name}_normal.jpg').convert('RGB').resize(size, Image.LANCZOS), np.float32)/127.5-1
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    normal[..., :2] -= normal[..., :2].mean((0, 1))
    panels = [normal[..., 0]*.5+.5, normal[..., 1]*.5+.5, np.sqrt(np.clip(ratio, 0, 4)/4)]
    image = Image.fromarray((np.concatenate(panels, 1)*255+.5).clip(0, 255).astype(np.uint8))
    path = out/f'mat-{name}.webp'
    image.convert('RGB').save(path, quality=QUALITY[name], method=6)
    print(json.dumps({'name': name, 'bytes': path.stat().st_size, 'contrast': round(float(ratio.std()), 3)}))


if __name__ == '__main__':
    source, out = map(pathlib.Path, sys.argv[1:3])
    for name in SIZES:
        if (source/f'{name}_albedo.jpg').exists():
            pack(name, source, out)
