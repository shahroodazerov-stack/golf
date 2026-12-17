from geometry import *
from scipy.spatial import cKDTree
import fast_simplification as fs
import json
out=Path('../golf/public/assets')
m=Model('coast_rocks_01')
file,tri,pos,norm,uv=list(m.parts())[-1]
p,t=fs.simplify(pos.copy(),tri.astype('int32'),target_count=9000,agg=6)
print(p.shape,t.shape)
tree=cKDTree(pos);ids=tree.query(p)[1]
obj={'v':np.round(p,4).flatten().tolist(),'uv':np.round(uv[ids].astype('float64'),5).flatten().tolist(),'f':t.flatten().tolist()}
(out/'outcrop.json').write_text(json.dumps(obj,separators=(',',':')))
