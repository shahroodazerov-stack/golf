"""Compare the rendered round to the reference at matching timecodes."""
import argparse,csv,time
from pathlib import Path
import cv2
import numpy as np
from motion import analyze

def read(path,wait):
    while not path.is_file():
        if not wait: raise FileNotFoundError(path)
        time.sleep(1)
    image=cv2.imread(str(path))
    if image is None or image.shape!=(360,640,3):
        raise ValueError(f'Invalid frame {path}')
    return image

def compare(a,b,old):
    ref,ga=analyze(a,old[0])
    sim,gb=analyze(b,old[1])
    def compact(g):
        return cv2.resize(g,(80,45),interpolation=cv2.INTER_AREA).astype(float)
    x,y=compact(ga),compact(gb)
    # Global luminance and contrast from low-frequency content. Fine texture
    # differs between the JPEG capture and the source video codec.
    score=((2*x.mean()*y.mean()+6.5025)/(x.mean()**2+y.mean()**2+6.5025)
        *(2*((x-x.mean())*(y-y.mean())).mean()+58.5225)/(x.var()+y.var()+58.5225))
    delta=cv2.absdiff(a,b)
    values=[x.mean(),y.mean(),np.abs(x-y).mean(),delta.mean(),score]
    for slices in [np.s_[:90],np.s_[130:245],np.s_[248:]]:
        values.extend((b[slices].mean(axis=(0,1))-a[slices].mean(axis=(0,1)))[::-1])
    for i,j in zip(ref[:8],sim[:8]):
        values.extend([i,j])
    return [round(v,4) for v in values],(ga,gb)

def report():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('reference',type=Path)
    parser.add_argument('capture',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('start',type=int)
    parser.add_argument('end',type=int)
    parser.add_argument('--wait',action='store_true')
    a=parser.parse_args()
    n=a.start
    header=['frame','luma_ref','luma_render','coarse_error','error','global_similarity']
    header+=[f'{region}_{channel}' for region in ('top','mid','base') for channel in 'rgb']
    header+=[f'{k}_{suffix}' for k in ('motion','score_err','shirt_area','shirt_x','shirt_y','shirt_angle','pan','tilt') for suffix in ('ref','render')]
    if a.output.is_file() and a.output.stat().st_size:
        with a.output.open(newline='') as f:
            reader=csv.reader(f)
            if next(reader)!=header: raise ValueError('Unexpected columns')
            for row in reader:
                if int(row[0])!=n or len(row)!=len(header): raise ValueError(f'Invalid row {n}')
                n+=1
    def images(frame):
        return read(a.reference/f'{frame}.png',a.wait),read(a.capture/f'{frame}.jpg',a.wait)
    old=(None,None)
    if n>a.start: old=tuple(cv2.cvtColor(im,cv2.COLOR_BGR2GRAY) for im in images(n-1))
    with a.output.open('a',newline='') as f:
        w=csv.writer(f)
        if not f.tell():w.writerow(header)
        for frame in range(n,a.end):
            row,old=compare(*images(frame),old)
            w.writerow([frame,*row])
            f.flush()
if __name__=='__main__':
    report()
