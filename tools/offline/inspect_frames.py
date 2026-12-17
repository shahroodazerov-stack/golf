"""Measure each decoded video frame and make chronological contact sheets."""
from pathlib import Path
import cv2, numpy as np, csv, sys, time
def sheet(start,end,step,columns):
 imgs=[]
 for n in range(start,end,step):
  f=cv2.imread('frames/%d.png'%n)
  if f is None:break
  cv2.putText(f,str(n),(1,70),cv2.FONT_HERSHEY_PLAIN,.65,(255,255,255))
  imgs.append(f)
 if imgs:
  while len(imgs)%columns:imgs.append(np.zeros_like(imgs[0]))
  cv2.imwrite('sheet.jpg',np.vstack([np.hstack(imgs[i:i+columns]) for i in range(0,len(imgs),columns)]),[cv2.IMWRITE_JPEG_QUALITY,95])
def analyze():
 prev=None
 with open('measurements.csv','w') as file:
  w=csv.writer(file)
  w.writerow('frame,time,change,shirt,shirt_x,shirt_y,shirt_w,shirt_h,score,feedback,sky,grassR,grassG,grassB'.split(','))
  for n in range(41936):
   path=Path(f'frames/{n}.png')
   while not path.exists() or path.stat().st_size<100:time.sleep(1)
   f=cv2.imread(str(path))
   while f is None:
    time.sleep(1)
    f=cv2.imread(str(path))
   change=cv2.absdiff(prev,f).mean() if prev is not None else 0
   b,g,r=cv2.split(f.astype('int16'))
   shirt=((r>44)&(r>1.85*g)&(r>1.7*b)).astype('uint8')
   _,_,sizes,_=cv2.connectedComponentsWithStats(shirt)
   x,y,wid,h,area=max(sizes[1:],key=lambda s:s[4],default=(0,0,0,0,0))
   blue=(b>r+24)&(b>g+6)
   grass=(g>1.4*b)&(g>.95*r)&(g>14)
   turf=np.median(f[grass],axis=0)[::-1] if grass.any() else [0]*3
   w.writerow([n,round(n/30,4),round(change,2),area,x,y,wid,h,blue[4:8,7:30].sum(),blue[37:52,90:121].sum(),(blue&(b>135)).sum(),*turf])
   if n%30==0:file.flush()
   prev=f
if __name__=='__main__':
 if len(sys.argv)>1:sheet(*map(int,sys.argv[1:]))
 else:analyze()
