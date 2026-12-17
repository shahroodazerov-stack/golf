from athlete import *
import struct
from scipy.sparse import coo_matrix
from collections import Counter
out=Path('../golf/public/assets')
bones=['pelvis','torso','neck','head']+[b+s for s in 'LR' for b in ['thigh','shin','foot','upper','lower','hand']]
def tag(name):
 part=name.split('.')[0]
 side=name[-1]
 for pre,label in [('upperleg','thigh'),('lowerleg','shin'),('foot','foot'),('toe','foot'),('upperarm','upper'),('lowerarm','lower'),('wrist','hand'),('finger','hand'),('metacarpal','hand')]:
  if part.startswith(pre):return label+side
 if part.startswith('neck'):return 'neck'
 if part in ['pelvis','root','spine05']:return 'pelvis'
 if part.startswith(('spine','breast','clavicle','shoulder')):return 'torso'
 return 'head'
W=np.zeros((len(v),len(bones)))
for b,rows in weights.items():
 for i,w in rows:W[i,bones.index(tag(b))]+=w
W/=np.maximum(W.sum(1),1e-8)[:,None]
pivots=[joint('root','tail'),joint('root','tail'),joint('neck01'),joint('head')]
for s in ['.L','.R']:
 for n in ['upperleg01','lowerleg01','foot','upperarm01','lowerarm01','wrist']:pivots.append(joint(n+s))
print(dict(zip(bones,np.round(pivots,3))))
obj={'names':bones,'pivots':np.round(pivots,6).tolist(),'groups':[]}
def writepart(label,P,U,F,B):
 ids,inv=np.unique(F,return_inverse=True)
 if len(ids)==0:return
 b=B[ids]; ix=np.argsort(-b,axis=1)[:,:4];bw=np.take_along_axis(b,ix,axis=1)
 bw/=np.maximum(bw.sum(1),1.e-8)[:,None]
 assert bw.sum(1).min()>.99
 tri=inv.reshape(-1,3)
 obj['groups'].append([label,len(ids),tri.size])
 stream.write(np.array(P[ids],'<f').tobytes())
 stream.write(np.array(U[ids],'<f').tobytes())
 stream.write(np.array(ix,'uint8').tobytes())
 stream.write(np.array(bw,'<f').tobytes())
 stream.write(np.array(tri,'<u4').tobytes())

def triangles(faces):
 return np.vstack((faces[:,[0,1,2]],faces[:,[0,2,3]]))
stream=open(out/'player.bin','wb')
# Retain only visible skin above neckline and exposed forearms.
G=[];uv=[];ids=[];reverse={}
for line in open('base.obj'):
 p=line.split()
 if not p:continue
 if p[0]=='g':name=p[1]
 if p[0]=='f' and name=='body':
  face=[]
  for vert in p[1:]:
   if vert not in reverse:
    i,j=map(int,vert.split('/')[:2])
    reverse[vert]=len(ids);ids.append(i-1);uv.append(vt[j-1])
   face.append(reverse[vert])
  G.append(face)
P=v[ids].copy();U=np.array(uv);B=W[ids].copy();F=triangles(np.array(G))
X,Y,Z=np.abs(P[F].mean(1)).T
S=B[F].mean(1)
ff=F[(Y>1.53)|((X>.235)&(Y<1.4)&(S[:,9]+S[:,15]<.8))]
writepart('skin',P,U,ff,B)
# A second skin topology is relaxed and expanded to fit the cut of each garment.
ids,inv=np.unique(groups['helper-tights'],return_inverse=True)
P=v[ids].copy();F=inv.reshape(-1,4);B=W[ids].copy()
U=np.zeros((len(P),2))
A=np.array([(i,j) for f in F for i,j in zip(f,np.roll(f,1))])
adj=coo_matrix((np.ones(len(A)),A.T),shape=(len(ids),len(ids))).tocsr()
adj=adj.multiply(1/np.maximum(1,adj.sum(1))).tocsr()
for _ in range(2):
 P+=.25*(adj@P-P)
norm=np.zeros_like(P)
for face in F:
 normal=np.cross(P[face[2]]-P[face[0]],P[face[3]]-P[face[1]])
 norm[face]+=normal
norm/=np.maximum(1e-9,np.linalg.norm(norm,axis=1))[:,None]
x,y,z=P.T
X,Y,Z=P[F].mean(1).T
sleeve=(abs(X)>.236)&(Y<1.45)
shirt=(Y>=1.018)&(Y<=1.57)&(~sleeve|(Y+(.33-abs(X))*.6>1.31))
trousers=(Y>=.107)&(Y<=1.068)
# Trouser hems fall over the shoe. Preserve the rear pocket and folds at knee.
expand=.012+.009*np.clip((.85-y)/.3,0,1)
expand+=.004*np.cos(y*126+x*18)*np.exp(-((y-.52)/.075)**2)
expand+=.008*np.clip((.35-y)/.2,0,1)
P2=P+norm*expand[:,None]
P2[:,1]-=.044*np.clip((.24-y)/.12,0,1)
P2[:,1]+=.009*np.clip((y-.98)/.05,0,1)
P2[:,2]+=.014*np.clip((.8-y)/.3,0,1)
writepart('pants',P2,U,triangles(F[trousers]),B)
P3=P+norm*(.011+.004*np.sin(y*78+x*23)*np.exp(-((y-1.12)/.11)**2))[:,None]
P3[:,1]-=.02*np.clip((1.13-y)/.09,0,1)
writepart('polo',P3,U,triangles(F[shirt]),B)
stream.close()
(out/'player.json').write_text(json.dumps(obj))
print(obj['groups'])
