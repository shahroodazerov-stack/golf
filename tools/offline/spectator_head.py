"""Build the high-detail spectator head from the existing MakeHuman export.

Run with NumPy, SciPy and fast-simplification 0.2 after uniform.py.
The optional argument is the path to public/assets.
"""
from pathlib import Path
import json
import sys

import fast_simplification as fs
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree


def skin(path):
    # Use only the connected exterior UV chart above the neck. The mouth
    # and eye interiors use separate islands and are replaced by closed
    # lips and eye surfaces at gallery distances.
    label, n, length = json.loads((path / 'player.json').read_text())['groups'][0]
    assert label == 'skin'
    data = (path / 'player.bin').read_bytes()
    pos = np.frombuffer(data, '<f4', n*3).reshape(-1,3)
    uv = np.frombuffer(data, '<f4', n*2, n*12).reshape(-1,2)
    faces = np.frombuffer(data, '<u4', length, n*40).reshape(-1,3)
    faces = faces[pos[faces,1].min(axis=1) > 1.55]
    graph = coo_matrix((np.ones(faces.size), (faces.ravel(), np.roll(faces,1,axis=1).ravel())), shape=(n,n))
    _, group = connected_components(graph, directed=False)
    head = group[np.argmax(pos[:,2] * (pos[:,1] > 1.65))]
    selected = faces[group[faces[:,0]] == head]
    ids, remap = np.unique(selected.ravel(), return_inverse=True)
    return pos[ids], uv[ids], remap.astype(np.int32).reshape(-1,3)


def project_uv(source, uv, faces, points):
    # Project each new point onto the closest of its neighbouring source
    # triangles, then transfer the UVs with barycentric weights.
    tri = source[faces].astype(np.float64)
    _, near = cKDTree(tri.mean(axis=1)).query(points,k=18)
    local = tri[near]
    a = local[:,:,0]
    axes = (local[:,:,1:] - a[:,:,None]).swapaxes(-1,-2)
    coeff = np.einsum('...ij,...j->...i', np.linalg.pinv(axes), points[:,None]-a)
    weights = np.maximum(0,np.concatenate((1-coeff.sum(axis=2,keepdims=True),coeff),axis=2))
    weights /= weights.sum(axis=2,keepdims=True)
    offset = (local * weights[:,:,:,None]).sum(axis=2) - points[:,None]
    closest = (np.arange(len(points)), np.argmin((offset**2).sum(axis=2),axis=1))
    return (uv[faces[near[closest]]] * weights[closest][:,:,None]).sum(axis=1)


def build(path):
    pos, uv, faces = skin(path)
    points, cells, collapses = fs.simplify(pos, faces, target_count=1792, agg=6, preserve_border=True, return_collapses=True)
    texture = project_uv(pos, uv, faces, points)
    # Unmoved boundary pairs occupy the same XYZ position on opposite
    # sides of the UV seam. Preserve each original side exactly.
    survivors = np.delete(np.arange(len(pos)),collapses[:,1])
    unchanged = np.linalg.norm(pos[survivors]-points,axis=1) < 1e-5
    texture[unchanged] = uv[survivors[unchanged]]
    data = np.column_stack((points,texture))
    assert len(points)<65536 and np.isfinite(data).all() and len(cells)<1920
    with (path/'spectatorHead.bin').open('wb') as output:
        # One uint32 vertex count, interleaved XYZ/UV and uint16 triangles.
        np.asarray([len(points)],'<u4').tofile(output)
        data.astype('<f4').tofile(output)
        cells.astype('<u2').tofile(output)


if __name__ == '__main__':
    build(Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[2]/'public/assets')
