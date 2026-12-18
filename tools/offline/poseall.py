"""Measure body landmarks and visibility where the player is present; local analysis only."""
from pose import angles,mp,vision
from pathlib import Path
import sys,time,cv2 as cv,numpy as np,json
fn='bodies.npy'
cont=Path(fn).exists()
a=np.lib.format.open_memmap(fn,mode='r+' if cont else 'w+',dtype='float32',shape=(41936,33,5))
if not cont:
 a[:]=np.nan
 a.flush()
for k,v in json.load(open('pose.json')).items():
 a[int(k)]=v[0] if v[0] else 0
opts=vision.PoseLandmarkerOptions(base_options=mp.tasks.BaseOptions(model_asset_path='pose_heavy.task'),num_poses=1,min_pose_detection_confidence=.24,min_pose_presence_confidence=.26)
with vision.PoseLandmarker.create_from_options(opts) as detector,open('native.csv') as measurements:
 fields=measurements.readline().strip().split(',')
 while True:
  offset=measurements.tell()
  line=measurements.readline()
  if not line.endswith('\n'):
   if '--wait' not in sys.argv:break
   time.sleep(5)
   measurements.seek(offset)
   continue
  row=dict(zip(fields,line.strip().split(',')))
  f=int(row['frame'])
  if not np.isnan(a[f,0,0]):continue
  area,cx,cy=int(row['shirt_px']),float(row['shirt_x']),float(row['shirt_y'])
  found=False
  if area>240 and area<15000:
   img=cv.cvtColor(cv.imread(f'key/{f}.png'),cv.COLOR_BGR2RGB)
   d=max(96,min(202,int(3.33*area**.5)))
   rect=(max(0,int(cx-d)),max(0,int(cy-.97*d)),min(640,int(cx+d)),min(360,int(cy+1.71*d)))
   p=angles(img,detector,rect)
   if p:
    pts=np.array(p)
    if np.linalg.norm(pts[[11,12,23,24],:2].mean(axis=0)-[cx,cy])<.63*d:
     a[f]=pts
     found=True
  if not found:a[f]=0
  if f%150==0 or f==41935:
   print(f,np.count_nonzero(a[:f+1,0,0]>0),flush=True)
   a.flush()
  if f==41935:break
