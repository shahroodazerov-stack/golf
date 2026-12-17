import numpy as np, json
from pathlib import Path
from collections import defaultdict
v=[]; groups=defaultdict(list); vt=[]
for line in open('base.obj'):
 p=line.split()
 if not p:continue
 if p[0]=='g':group=p[1]
 if p[0]=='v':v.append(list(map(float,p[1:])))
 if p[0]=='vt':vt.append(list(map(float,p[1:])))
 if p[0]=='f':groups[group].append([int(x.split('/')[0])-1 for x in p[1:]])
v=np.array(v)
for name,factor in [('african-male-young',.4),('asian-male-young',.38),('caucasian-male-young',.22),('universal-male-young-maxmuscle-averageweight',.79)]:
 delta=np.loadtxt(name+'.target')
 v[delta[:,0].astype(int)]+=delta[:,1:]*factor
body=np.unique(groups['body'])
v[:,1]-=v[body,1].min()
v*=1.83/v[body,1].max()
rig=json.load(open('default.mhskel'))
weights=json.load(open('default_weights.mhw'))['weights']
def joint(bone,tip='head'):
 return v[rig['joints'][rig['bones'][bone][tip]]].mean(axis=0)
if __name__=='__main__':
 print(len(v),len(body),v[body].min(0),v[body].max(0))
 for name in rig['bones']:
  if any(t in name for t in ('foot','neck','spine','head','arm','leg','shoulder','root','pelvis','eye','jaw','finger3','wrist')):
   print(name, joint(name).round(3),joint(name,'tail').round(3))
 print(len(groups['helper-tights']),len(groups['body']))
