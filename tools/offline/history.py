import numpy as np
from scipy.ndimage import binary_opening,binary_closing
a=np.genfromtxt('measurements.csv',delimiter=',',skip_header=1)
def episodes(s,m=18):
 s=binary_opening(binary_closing(s,iterations=7),iterations=5)
 return [(int(b),int(e)) for b,e in np.flatnonzero(np.diff(np.r_[False,s,False])).reshape(-1,2) if e-b>m]
if __name__=='__main__':
 print('high motion',episodes(a[:,2]>10,2))
 print('shirt',episodes(a[:,3]>12))
 print('score',episodes(a[:,8]>55))
 print('feedback',episodes(a[:,9]>25))
