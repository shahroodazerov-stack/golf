"""Grow the pieces of a skin photograph over the black gaps between them.

Mip levels and the pore relief both read a little past the edge of a piece.
Black there darkens the seam and raises a ridge along it.

    python3 tools/offline/bleed.py public/assets/complexion.webp
"""
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

path = sys.argv[1]
image = np.asarray(Image.open(path).convert("RGB"))
gap = ndimage.binary_opening(image.max(2) < 14, np.ones((5, 5)))
pieces, count = ndimage.label(gap)
sizes = ndimage.sum(gap, pieces, range(1, count + 1))
# Eye sockets and the mouth are dark on purpose. Only the background counts.
gap = pieces == 1 + int(np.argmax(sizes))
gap = ndimage.binary_dilation(gap, iterations=3)
away, nearest = ndimage.distance_transform_edt(gap, return_indices=True)
grown = image[nearest[0], nearest[1]].astype(np.float32)
smooth = np.stack([ndimage.gaussian_filter(grown[..., k], 5) for k in range(3)], -1)
blend = np.clip(away / 12, 0, 1)[..., None]
grown = grown * (1 - blend) + smooth * blend
# The credit in the corner of the picture stays legible.
near = gap & (away < 56)
near[:92, 740:] = False
out = np.where(near[..., None], grown, image)
Image.fromarray(out.round().astype(np.uint8)).save(path, quality=93, method=6)
