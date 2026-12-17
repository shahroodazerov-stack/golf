from athlete import *
import fast_simplification as fs
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
import json
from pathlib import Path
# Neutral spectator. Retarget the arm and leg spread of the A-pose before simplifying.
V=v.copy()
ww=np.zeros((len(v),4))
for b,items in weights.items():
 for i,w in items:
  if b.startswith(('upperarm','lowerarm','finger','wrist','metacarpal')):ww[i,0 if b.endswith('L') else 1]+=w
  elif b.startswith(('upperleg','lowerleg','foot','toe')):ww[i,2 if b.endswith('L') else 3]+=w
for idx,side in enumerate(['L','R']):
 s=1 if side=='L' else -1
 a=joint('upperarm01.'+side)
 elbow=joint('lowerarm01.'+side)
 wrist=joint('wrist.'+side)
 def align(d1,d2):return Rotation.align_vectors(d2/np.linalg.norm(d2),d1/np.linalg.norm(d1))[0]
 upper=align(elbow-a,np.array([s*.038,-.266,-.028]))
 elbow2=upper.apply(elbow-a)+a
 lower=align(wrist-elbow,np.array([s*.01,-.277,.09]))
 armp=np.zeros((len(v),))
 for name,items in weights.items():
  if name.startswith(('lowerarm','finger','wrist','metacarpal')) and name.endswith(side):
   for i,w in items:armp[i]+=w
 armp=np.clip(armp,0,1)[:,None]
 pos=(upper.apply(v-a)+a)*(1-armp)+(lower.apply(v-elbow)+elbow2)*armp
 V+=(pos-v)*ww[:,idx,None]
 V[:,0]-=s*np.clip((.96-v[:,1]),0,.9)*.071*ww[:,idx+2]
 V[:,2]+=np.clip(1-v[:,1],0,.95)*.023*ww[:,idx+2]*s
ids,F=np.unique(groups['body'],return_inverse=True)
tri=np.vstack([F[:,[0,1,2]],F[:,[0,2,3]]]).astype(np.int32)
pos=V[ids]
out=Path('../golf/public/assets')
def export(n,name):
 p,t=fs.simplify(pos,tri,target_count=n,agg=7)
 print(p.shape,t.shape)
 x,y,z=p.T
 s=np.sign(x)
 arms=(np.abs(x)>.19)&(y<1.47)&(y>.69)
 p[:,0]+=np.where((y<1)&(~arms),s*.008,0)
 p[:,0]+=np.where((y>=1)&(y<1.48)&(~arms),s*.012,0)
 p[:,2]+=.02*np.sign(z-.022)*((y<1.51)&(y>.07)&(~arms))
 # Fit hem, folds and collars
 p[:,2]+=np.sin(86*y+34*x)*.003*(y<1.37)
 p[:,0]+=np.sin(y*94)*.002*(y<1)
 obj={'v':np.round(p,4).flatten().tolist(),'f':t.flatten().tolist()}
 (out/name).write_text(json.dumps(obj,separators=(',',':')))
export(712,'fan.json')
export(2000,'near.json')
