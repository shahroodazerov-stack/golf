import sys,json,os
from pathlib import Path
import mediapipe as mp
from mediapipe.tasks.python import vision
import cv2 as cv
import numpy as np
cv.setNumThreads(1)
def roi(i,f):
 if f<292:
  mid=int(np.interp(f,[0,36,60,82,113,155,291],[320,322,328,340,342,343,335]))
  return (mid,95,530,360) if i else (130,95,mid,360)
 if f<480:return (92,77,326,360)
 if f<681:return (60,60,390,360)
 return (0,0,640,360)
def angles(m,detector,bounds):
 x,y,r,b=bounds
 p=m[y:b,x:r]
 im=cv.copyMakeBorder(p,20,22,20,20,cv.BORDER_CONSTANT,value=(75,95,70))
 res=detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.ascontiguousarray(im)))
 if not res.pose_landmarks:return []
 return [[round(x-20+a.x*im.shape[1],3),round(y-20+a.y*im.shape[0],3),round(a.z*im.shape[1],3),round(a.visibility,3),round(a.presence,3)] for a in res.pose_landmarks[0]]
def capture():
 folder,dest=sys.argv[1:3]
 base=mp.tasks.BaseOptions(model_asset_path='pose_heavy.task')
 opts=vision.PoseLandmarkerOptions(base_options=base,num_poses=1,min_pose_detection_confidence=.23,min_pose_presence_confidence=.23)
 ids=[int(f) for f in sys.argv[3:]] if sys.argv[3:] else range(677)
 records={}
 if Path(dest).exists():records=json.load(open(dest))
 with vision.PoseLandmarker.create_from_options(opts) as detector:
  for f in ids:
   if str(f) in records:continue
   fn=Path(folder)/f'{f}.png'
   if not fn.exists():fn=fn.with_suffix('.jpg')
   img=cv.cvtColor(cv.imread(str(fn)),cv.COLOR_BGR2RGB)
   poses=[angles(img,detector,roi(i,f)) for i in range(2 if f<292 else 1)]
   records[str(f)]=poses
   if f%10==0 or len(ids)<30:
    Path(dest+'.tmp').write_text(json.dumps(records));os.replace(dest+'.tmp',dest)
    print(f,[[l[:2] for l in [p[0],p[15],p[16],p[27],p[28]]] if p else 'lost' for p in poses],flush=True)
 Path(dest).write_text(json.dumps(records))
if __name__=='__main__':capture()
