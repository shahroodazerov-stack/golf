from geometry import *
from scipy.spatial import cKDTree
import fast_simplification as fs
import json
out=Path('../golf/public/assets')
m=Model('tree_small_02')
file,tri,pos,norm,uv=list(m.parts())[-1]
p,t=fs.simplify(pos.copy(),tri.astype('int32'),target_count=4600,agg=6)
print(p.shape,t.shape)
tree=cKDTree(pos);ids=tree.query(p)[1]
obj={'v':np.round(p,4).flatten().tolist(),'uv':np.round(uv[ids].astype('float64'),5).flatten().tolist(),'f':t.flatten().tolist()}
(out/'trunk.json').write_text(json.dumps(obj,separators=(',',':')))
