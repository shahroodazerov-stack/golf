"""Bake the near gallery: ten dressed people on two bodies, one atlas.

  python3 -I tools/offline/cast.py PACKS WORK
  node tools/offline/cast.mjs WORK public/assets

PACKS holds the unpacked CC0 asset packs of the MakeHuman community (system
assets, skins01 to 03, shirts01, dress01, glasses01, hair01, shoes01) merged
into one folder. Read the header of an item before using it: some in these
packs still name another licence. This half dresses the bodies, cuts away
hidden skin and cloth, binds everything to the joints that `castFigure.js`
poses and packs the atlas. The second half simplifies the
meshes and writes `cast.bin`. Needs numpy, scipy, opencv, trimesh and embreex.
"""
import sys,json,glob,copy
from pathlib import Path
import numpy as np,cv2,trimesh
import scipy.sparse as sp
from scipy.sparse.linalg import splu
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt
PACKS,WORK=Path(sys.argv[1]),Path(sys.argv[2])
# Every face of a sex fits every body of that sex: name, tone (linear), and
# the range its hair is drawn from, 0 black to 1 white.
FACES={
 'man':[('young_caucasian_male',(.58,.305,.205),(.2,.8)),('young_caucasian_male2',(.5,.25,.16),(.3,.72)),
  ('middleage_caucasian_male',(.52,.262,.172),(.25,.95)),('old_caucasian_male',(.55,.26,.18),(.89,1)),
  ('middleage_asian_male',(.5,.272,.164),(0,.12)),('old_asian_male',(.42,.215,.13),(0,.96)),
  ('young_african_male',(.165,.074,.043),(0,.05)),('middleage_african_male',(.105,.049,.031),(0,.08))],
 'woman':[('young_caucasian_female',(.6,.33,.235),(.35,.88)),('young_caucasian_female2',(.52,.27,.18),(.2,.8)),
  ('middleage_caucasian_female',(.57,.3,.205),(.3,.9)),('old_caucasian_female',(.6,.33,.24),(.86,1)),
  ('middleage_asian_female',(.52,.29,.18),(0,.12)),('young_african_female',(.2,.09,.053),(0,.06)),
  ('middleage_african_female',(.13,.06,.037),(0,.1))]}
SKIN,SHIRT,TROUSERS,SHOE,HAIR,CAP,FIXED,GLASSES=range(8)
EYE,COLLAR=12,13   # 8 to 11 are the belongings that cast.js adds
BONES=['chest','head','upper+','fore+','palm+','upper-','fore-','palm-','pelvis','thigh+','shin+','foot+','thigh-','shin-','foot-','twist+','twist-']
bone=BONES.index
smooth=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1))
unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)

# Joints in the decimetres of the source, for the side x > 0.
BODIES={
 'man':dict(mesh='proxymeshes/male_generic',stature=1.83,waist=1.45,neck=[0,7.02,.28],skull=[0,7.55,.42],
  shoulder=[1.72,5.78,.1],elbow=[3.48,3.98,.3],wrist=[4.86,2.65,2.02],knuckle=[5.2,2.05,2.95],
  hip=[.98,.25,.22],knee=[1.52,-3.12,.22],ankle=[2.0,-7.25,.12],toe=[2.18,-8.0,1.7],top=9.3),
 'woman':dict(mesh='proxymeshes/female_generic',stature=1.70,waist=1.0,neck=[0,5.55,.26],skull=[0,6.05,.38],
  shoulder=[1.5,4.62,.12],elbow=[3.05,2.88,.24],wrist=[4.21,1.66,1.55],knuckle=[4.55,1.0,2.4],
  hip=[.92,-.1,.32],knee=[1.36,-3.7,.44],ankle=[1.71,-7.2,.24],toe=[1.8,-8.0,1.6],top=7.86),
}

def load(path):
    v=[];vt=[];fv=[];ft=[]
    for line in open(path,errors='replace'):
        p=line.split()
        if not p:continue
        if p[0]=='v':v.append([float(a) for a in p[1:4]])
        elif p[0]=='vt':vt.append([float(a) for a in p[1:3]])
        elif p[0]=='f':
            c=[q.split('/') for q in p[1:]]
            for k in range(1,len(c)-1):
                t=[c[0],c[k],c[k+1]]
                fv.append([int(q[0])-1 for q in t]);ft.append([int(q[1])-1 if len(q)>1 and q[1] else 0 for q in t])
    return np.array(v),np.array(vt) if vt else np.zeros((1,2)),np.array(fv),np.array(ft)

def pieces(F,n):
    e=np.vstack([F[:,[0,1]],F[:,[1,2]]])
    return connected_components(sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n)),False)[1]

class Part:
    """One garment, or the visible skin, with its own points and texture."""
    def __init__(s,V,UV,F,FT,region,image,**k):
        s.V,s.UV,s.F,s.FT,s.region,s.image=V.copy(),UV,F,FT,region,image
        s.sheet=FT   # the whole layout, so that people share the tiles of a garment
        s.normal=k.get('normal');s.density=k.get('density',250);s.look=k.get('look','plain');s.name=k.get('name','')
        s.budget=k.get('budget',(400,100,30));s.alpha=k.get('alpha',False);s.weights=None;s.growth=None;s.focus=k.get('focus',[]);s.loose=not k.get('fits',False);s.trim=False
    def keep(s,mask):
        s.F,s.FT=s.F[mask],s.FT[mask]
        return s
    def normals(s):
        n=np.zeros_like(s.V);a=s.V[s.F]
        c=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0])
        for k in range(3):np.add.at(n,s.F[:,k],c)
        return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)

def garment(folder,region,only=None,**k):
    d=PACKS/folder
    V,UV,F,FT=load(glob.glob(str(d/'*.obj'))[0])
    if only is not None:
        l=pieces(F,len(V))[F[:,0]];keep=np.isin(l,only);F,FT=F[keep],FT[keep]
    names=sorted(p for e in ('png','jpg') for p in glob.glob(str(d/('*.'+e))))
    pick=lambda *w:next((p for q in w for p in names if q in Path(p).name.lower()),None)
    image=k.pop('image',None) or pick('diffuse','base_color','diff') or names[0]
    return Part(V,UV,F,FT,region,(image,pick('_ao')),normal=pick('norm'),name=folder.split('/')[-1],**k)

def cut(part,y,flare=0,centre=None):
    """Turn trousers into shorts: clip them at a height and turn up a hem."""
    V,F,FT,UV=part.V,part.F,part.FT,part.UV
    nv,nt=[list(map(list,V)),list(map(list,UV))]
    made={};of,oft=[],[]
    def split(a,b,ta,tb):
        key=(min(a,b),max(a,b),min(ta,tb),max(ta,tb))
        if key not in made:
            t=(y-V[a,1])/(V[b,1]-V[a,1])
            where=(min(a,b),max(a,b))
            if where not in made:made[where]=len(nv);nv.append(list(V[a]+(V[b]-V[a])*t))
            nt.append(list(UV[ta]+(UV[tb]-UV[ta])*t));made[key]=(made[where],len(nt)-1)
        return made[key]
    for f,t in zip(F,FT):
        poly=[]
        for k in range(3):
            a,b,ta,tb=f[k],f[(k+1)%3],t[k],t[(k+1)%3]
            if V[a,1]>=y:poly.append((a,ta))
            if (V[a,1]>=y)!=(V[b,1]>=y):poly.append(split(a,b,ta,tb))
        for k in range(1,len(poly)-1):
            of.append([poly[0][0],poly[k][0],poly[k+1][0]]);oft.append([poly[0][1],poly[k][1],poly[k+1][1]])
    part.V,part.UV,part.F,part.FT=np.array(nv),np.array(nt),np.array(of),np.array(oft)
    part.sheet=np.vstack([part.sheet,part.FT])
    if flare:
        c=np.sign(part.V[:,0])*centre[0]
        s=1+flare*smooth(y+3.2,y,part.V[:,1])
        part.V[:,0]=c+(part.V[:,0]-c)*s;part.V[:,2]=centre[2]+(part.V[:,2]-centre[2])*s
    return part

def l_near(A,B):return cKDTree(B).query(A)[0]

class Body:
    def __init__(s,kind):
        b=BODIES[kind];s.kind=kind;s.spec=b
        d=PACKS/b['mesh'];s.V,s.UV,s.F,s.FT=load(glob.glob(str(d/'*.obj'))[0])
        s.joint={k:np.array(b[k],float) for k in ('neck','skull','shoulder','elbow','wrist','knuckle','hip','knee','ankle','toe')}
        s.weights=s.bind();s.relax()
    def relax(s):
        """Curl and close the outstretched fingers as a hand hangs at rest."""
        for side in (1,-1):
            m=np.array([side,1,1.]);V=s.V*m;w=s.joint['wrist'];d=unit(s.joint['knuckle']-w);H=s.weights[:,bone('palm+' if side>0 else 'palm-')]>.5
            q=V[H]-w;q=q-(q@d)[:,None]*d;t=np.linalg.eigh(q.T@q)[1][:,2];e=q@t;t=unit(t*(1 if e.max()>-e.min() else -1));t=unit(t-d*(t@d));p=np.cross(d,t);s.thumb=t
            A=(V-w)@np.c_[d,t,p];far=A[H][:,0].max();new=A.copy()
            def part(at,thumb):
                on=H&(A[:,0]>at*far);l=pieces(s.F[on[s.F].all(1)],len(V))
                found=[on&(l==i) for i in np.unique(l[on]) if (on&(l==i)).sum()>20]
                return [f for f in found if (A[f][:,1].mean()>.2*far)==thumb]
            fingers=sorted(part(.63,False),key=lambda f:-A[f][:,1].mean());assert len(fingers)==4
            thumb=part(.46,True)[0]
            own=np.zeros((len(V),4));lines=[]
            for i,f in enumerate(fingers):
                o=A[f].mean(0);u=np.linalg.eigh(np.cov((A[f]-o).T))[1][:,2];u*=np.sign(u[0]);base=o+u*(.47*far-o[0])/u[0]
                lines.append((base,u,((A[f]-base)@u).max()))
            for i,(base,u,L) in enumerate(lines):own[:,i]=np.exp(-((A[:,1]-base[1]-u[1]/u[0]*(A[:,0]-base[0]))/(.055*far))**2)
            own/=own.sum(1,keepdims=True)+1e-12
            for i,f in enumerate(fingers):own[f]=np.eye(4)[i]
            mean=np.mean([u for _,u,_ in lines],0);out=np.zeros_like(A)
            for i,(base,u,L) in enumerate(lines):
                # Close the spread, then bend at the three joints.
                turn=.72*(np.arctan2(mean[1],mean[0])-np.arctan2(u[1],u[0]));along=(A-base)@u;a=turn*smooth(-.1*L,.2*L,along);c,n=np.cos(a),np.sin(a);D=A-base
                B=np.c_[D[:,0]*c-D[:,1]*n,D[:,0]*n+D[:,1]*c,D[:,2]];c,n=np.cos(turn),np.sin(turn)
                u=unit(np.array([u[0]*c-u[1]*n,u[0]*n+u[1]*c,u[2]]));h=unit(np.cross(u,[0,0,1]));up=np.cross(h,u);amount=[.8,.93,1.06,1.22][i]
                x=B@u;grid=np.linspace(0,L*1.05,80);bend=amount*sum(k*smooth(j-.09,j+.09,grid/L) for j,k in ((.05,.42),(.44,.62),(.72,.34)))
                step=grid[1];cx=np.r_[0,np.cumsum(np.cos(bend[:-1]))*step];cz=np.r_[0,np.cumsum(np.sin(bend[:-1]))*step];g=np.clip(x,0,None);b=np.interp(g,grid,bend);ax=np.where(x>0,np.interp(g,grid,cx),x);az=np.interp(g,grid,cz)
                y,z=B@h,B@up
                out+=own[:,[i]]*(base+(ax-z*np.sin(b))[:,None]*u+(az+z*np.cos(b))[:,None]*up+y[:,None]*h)
            k=smooth(.42*far,.5*far,A[:,0])*H;k[thumb]=0;notes=~thumb&(A[:,1]>.2*far)&(A[:,0]<.6*far)&(l_near(A,A[thumb])<.12*far);k[notes]*=.0 if notes.any() else 1
            new=A+(out-A)*k[:,None]
            # The thumb falls towards the first finger.
            o=A[thumb].mean(0);hinge=np.array([.27*far,.17*far,.05*far]);k=H*smooth(.2*far,.32*far,A[:,1])*(~np.any(fingers,0));a=-.3*k;D=new-hinge;c,n=np.cos(a),np.sin(a)
            new=hinge+np.c_[D[:,0]*c-D[:,1]*n,D[:,0]*n+D[:,1]*c,D[:,2]+.12*far*k*0]
            s.V=np.where(H[:,None],(w+new@np.c_[d,t,p].T)*m,s.V)
    def normals(s):return Part(s.V,s.UV,s.F,s.FT,0,None).normals()
    def segments(s):
        j=s.joint;m=np.array([-1,1,1.]);out=[]
        waist=np.array([0,s.spec['waist'],.25])
        out+=[('chest',waist+[0,.5,0],j['neck']),('head',j['skull'],np.array([0,s.spec['top']-.6,.5])),('pelvis',waist-[0,.4,0],np.array([0,j['hip'][1]-.3,.25]))]
        for sign,f in (('+',1),('-',m)):
            q={k:v*f for k,v in j.items()}
            out+=[('chest',(waist+j['neck'])/2+[0,1.2,0],q['shoulder']*[.62,1,1]),('chest',waist+[0,.5,0]+q['hip']*[.6,0,0],q['shoulder']*[.7,.9,1]),
             ('upper'+sign,q['shoulder'],q['elbow']),('fore'+sign,q['elbow'],q['wrist']),('palm'+sign,q['wrist'],q['knuckle']),
             ('pelvis',np.array([0,j['hip'][1]+.3,.25]),q['hip']),('thigh'+sign,q['hip']-[0,.35,0],q['knee']),('shin'+sign,q['knee'],q['ankle']),('foot'+sign,q['ankle'],q['toe'])]
        return out
    def bind(s):
        # Heat from the nearest bone spreads over the skin (Baran and Popović).
        V,F=s.V,s.F;n=len(V);seg=s.segments()
        D=np.full((n,len(BONES)),1e9)
        for name,a,b in seg:
            t=np.clip(((V-a)@(b-a))/((b-a)@(b-a)),0,1)
            D[:,bone(name)]=np.minimum(D[:,bone(name)],np.linalg.norm(V-(a+t[:,None]*(b-a)),axis=1))
        # The two sides never share a limb.
        for k,name in enumerate(BONES):
            if name[-1]=='+':D[V[:,0]<-.02,k]=1e9
            if name[-1]=='-':D[V[:,0]>.02,k]=1e9
        L=sp.lil_matrix((n,n)).tocsr()
        rows,cols,vals=[],[],[]
        for k in range(3):
            i,j,o=F[:,k],F[:,(k+1)%3],F[:,(k+2)%3]
            a,b=V[i]-V[o],V[j]-V[o]
            cot=(a*b).sum(1)/np.maximum(np.linalg.norm(np.cross(a,b),axis=1),1e-9)
            cot=np.clip(cot,.02,20)/2
            rows+=[i,j,i,j];cols+=[j,i,i,j];vals+=[-cot,-cot,cot,cot]
        L=sp.coo_matrix((np.concatenate(vals),(np.concatenate(rows),np.concatenate(cols))),(n,n)).tocsc()
        area=np.zeros(n)
        tri=V[F];ar=np.linalg.norm(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=1)/6
        for k in range(3):np.add.at(area,F[:,k],ar)
        near=D.argmin(1);h=area*.9/np.maximum(D.min(1),.12)**2
        solve=splu((L+sp.diags(h+1e-9)).tocsc())
        W=np.zeros((n,len(BONES)))
        for k in range(len(BONES)):
            p=np.where(near==k,h,0.)
            if p.any():W[:,k]=solve.solve(p)
        W=np.maximum(W,0);W/=W.sum(1,keepdims=True)
        # The roll of the hand is shared along the forearm.
        for sign,f in (('+',1),('-',np.array([-1,1,1.]))):
            e,w=s.joint['elbow']*f,s.joint['wrist']*f
            t=((V-e)@(w-e))/((w-e)@(w-e))
            share=smooth(.18,.72,t)
            W[:,bone('twist'+sign)]=W[:,bone('fore'+sign)]*share
            W[:,bone('fore'+sign)]*=1-share
        return W
    def fit(s,part,cloth=True):
        """Give cloth the weights of the skin under it, smoothed over the cloth."""
        dist,at=cKDTree(s.V).query(part.V,k=8 if cloth else 1)
        if not cloth:part.weights=s.weights[at];return part
        w=1/(dist+.08)**2;w/=w.sum(1,keepdims=True)
        W=(s.weights[at]*w[...,None]).sum(1)
        n=len(part.V);e=np.vstack([part.F[:,[0,1]],part.F[:,[1,2]],part.F[:,[2,0]]])
        A=sp.coo_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(n,n)).tocsr();A.data[:]=1
        A=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
        for _ in range(part.soft if hasattr(part,'soft') else 5):W=.5*W+.5*(A@W)
        part.weights=W/np.maximum(W.sum(1,keepdims=True),1e-9)
        return part

def hidden(part,covers,reach=.7):
    """Which points lie under one of the covers, seen along their normals."""
    if not len(covers):return np.zeros(len(part.V),bool)
    V=np.vstack([c.V for c in covers]);k=np.cumsum([0]+[len(c.V) for c in covers])
    F=np.vstack([c.F+o for c,o in zip(covers,k)])
    m=trimesh.Trimesh(V,F,process=False);n=part.normals();under=np.zeros(len(part.V),bool)
    for bend in ([0,0,0],[.5,.3,0],[-.5,.3,0],[0,.4,.5],[0,.4,-.5],[0,-.6,0]):
        d=unit(n+np.array(bend));loc,ray,_=m.ray.intersects_location(part.V-n*.16,d,multiple_hits=False)
        hit=np.zeros(len(part.V),bool);hit[ray]=np.linalg.norm(loc-part.V[ray],axis=1)<reach
        under=hit if bend==[0,0,0] else under&hit
    return under

def clear(part,V,N,gap,reach=.6,way=1):
    """Lift cloth that sinks into what it covers, or tuck in what lies under it."""
    e=np.vstack([part.F[:,[0,1]],part.F[:,[1,2]],part.F[:,[2,0]]]);n=len(part.V);tree=cKDTree(V)
    A=sp.coo_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(n,n)).tocsr();A.data[:]=1
    A=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
    for _ in range(4):
        d,at=tree.query(part.V,k=4);w=1/(d+.02)**2;w/=w.sum(1,keepdims=True)
        out=unit((N[at]*w[...,None]).sum(1));deep=((part.V[:,None]-V[at])*N[at]).sum(2)
        lift=np.where(d[:,0]<reach,np.maximum(0,gap-way*(deep*w).sum(1)),0)
        for _ in range(3):lift=np.maximum(lift*.6,A@lift)
        part.V=part.V+way*out*np.minimum(lift,.4)[:,None]

def raised(part,up):
    part.V[:,1]+=up*smooth(1,3.5,part.V[:,1]);return part

def hem(part,above,below,drop):
    part.V[:,1]-=drop*smooth(above,below,part.V[:,1]);return part

def peel(part,covers,reach=.7,tuck=.05,rings=1,least=0):
    h=hidden(part,covers,reach)
    if least:
        # A few rays that strike a strap must not leave holes in the skin.
        e=np.vstack([part.F[:,[0,1]],part.F[:,[1,2]]]);e=e[h[e].all(1)];n=len(h)
        l=connected_components(sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n)),False)[1];h&=np.bincount(l)[l]>=least
    keep=~h
    for _ in range(rings):
        f=keep[part.F].any(1);grown=np.zeros_like(keep);grown[part.F[f]]=True;keep=grown|keep
    part.keep(keep[part.F].all(1))
    part.V=np.where(h[:,None],part.V-part.normals()*tuck,part.V) if tuck else part.V
    return part

def eyes(body,colour):
    """Eyeballs of the pack, moved to the middle of the lids."""
    V,UV,F,FT=load(str(PACKS/'eyes/low-poly/low-poly.obj'))
    image=str(PACKS/f'eyes/materials/{colour}_eye.png')
    man=body.kind=='man'
    centre=np.array([.317,8.16,1.262]) if man else np.array([.31,6.758,1.084]);radius=.137 if man else .134
    for s in (1,-1):
        side=V[:,0]*s>0;c=(V[side].max(0)+V[side].min(0))/2;r=(V[side].max(0)-V[side].min(0)).max()/2;c[2]=V[side][:,2].max()-r
        V[side]=(V[side]-c)*radius/r+centre*[s,1,1]
    p=Part(V,UV,F,FT,EYE,(image,None),density=60,look='photo',name='eyes',budget=(124,28,0))
    # The shader draws the iris. It needs the place on the ball, not a picture.
    p.local=np.clip(np.where(V[:,:1]>0,V-centre,V-centre*[-1,1,1])[:,:2]/radius*.5+.5,0,1)
    f=p.V[p.F].mean(1);z=np.where(f[:,0]>0,centre[2],centre[2])
    return p.keep(f[:,2]>z+.02)

def atlasLook(part):
    """The picture of a garment as it goes into the atlas, linear and neutral."""
    im=cv2.imread(part.image[0],cv2.IMREAD_UNCHANGED);alpha=None
    if im.ndim==2:im=cv2.cvtColor(im,cv2.COLOR_GRAY2BGR)
    if im.shape[2]==4:alpha=im[...,3]/255.;im=im[...,:3]
    rgb=(im[...,::-1]/255.)**2.2
    if part.look=='photo':out=rgb
    else:
        L=rgb@np.array([.2126,.7152,.0722])
        used=np.zeros(L.shape,np.uint8);h,w=L.shape
        for t in part.UV[part.FT]:cv2.fillConvexPoly(used,(np.c_[t[:,0]%1.0001*w,(1-t[:,1]%1.0001)*h]).astype(np.int32),1)
        inside=used>0
        if alpha is not None and part.alpha:inside&=alpha>.6
        mid=np.median(L[inside]) if inside.any() else L.mean()
        rel=L/max(mid,1e-3)
        if part.look=='plain':rel=np.ones_like(L)
        elif part.look=='soft':rel=np.clip(rel,.2,2.)**.32
        elif part.look=='denim':rel=np.clip(rel,.1,2.4)**.82
        elif part.look=='hair':rel=np.clip(rel,.1,3.4)**1.15
        if part.image[1] and part.look in('plain','soft','denim'):
            ao=cv2.imread(part.image[1],cv2.IMREAD_GRAYSCALE)/255.
            ao=cv2.resize(ao,(w,h),interpolation=cv2.INTER_AREA);top=np.percentile(ao[inside],85)
            rel=rel*np.clip(ao/top,.25,1.12)**(1.25 if part.region!=TROUSERS else .4)
        out=np.repeat((rel*.42)[...,None],3,2)
    return np.clip(out,0,1),(alpha if part.alpha else None)

def skyline(boxes,W,H):
    """Place boxes, tallest first, each as low as it will go."""
    sky=[(0,0,W)];at={};top=0
    for k,(w,h) in sorted(boxes.items(),key=lambda b:-b[1][1]):
        best=None
        for i,(x,_,_) in enumerate(sky):
            if x+w>W:break
            y=0;n=i;left=w
            while left>0:y=max(y,sky[n][1]);left-=sky[n][2];n+=1
            if y+h<=H and (best is None or y<best[1]):best=(x,y)
        if best is None:return None
        x,y=best;at[k]=np.array([x,y]);top=max(top,y+h);new=[]
        for a,b,c in sky:
            if a+c<=x or a>=x+w:new.append((a,b,c));continue
            if a<x:new.append((a,b,x-a))
            if a+c>x+w:new.append((x+w,b,a+c-x-w))
        sky=sorted(new+[(x,y+h,w)])
    return at,top

PAD=3
class Atlas:
    def __init__(s,w,h):s.w,s.h=w,h;s.parts=[];s.tiles={};s.skins={'man':{},'woman':{}};s.size={}
    def add(s,part,kind):
        """Split a part into islands of its layout and ask a tile for each."""
        s.parts.append(part);part.kind=kind;part.tile=np.empty(len(part.F),object);skin=part.region==SKIN
        whole=part.FT if skin else part.sheet
        layout=part.whole if skin else whole
        islands=pieces(layout,len(part.UV));all_=islands[whole[:,0]];ids=islands[part.FT[:,0]]
        if skin:
            # Left and right limbs share an island with the trunk.
            side=lambda f:np.where(part.name=='chest' or part.name=='face',0,np.sign(part.V[f].mean(1)[:,0])).astype(int)
            ids=ids*3+side(part.F)+1;all_=ids
        for i in np.unique(ids):
            f=np.where(ids==i)[0];u=part.UV[whole[all_==i]].reshape(-1,2);lo,hi=u.min(0)-.001,u.max(0)+.001
            a=part.V[part.F[f]];t=part.UV[part.FT[f]]
            area=np.linalg.norm(np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]),axis=1).sum()/2*part.scale**2
            q=np.abs((t[:,1,0]-t[:,0,0])*(t[:,2,1]-t[:,0,1])-(t[:,2,0]-t[:,0,0])*(t[:,1,1]-t[:,0,1])).sum()/2
            rate=min(part.density*np.sqrt(area/max(q,1e-9)),s.source(part.image[0]))   # pixels per unit of the layout
            if skin:
                store=s.skins[kind];key=(part.name,int(i))
                if key in store:
                    o=store[key];o['lo']=np.minimum(o['lo'],lo);o['hi']=np.maximum(o['hi'],hi);o['rate']=max(o['rate'],rate)
                else:store[key]=dict(lo=lo,hi=hi,rate=rate)
            else:
                store=s.tiles;key0=(part.image[0],part.look,part.density);key=key0+(tuple((lo*200).round()),tuple((hi*200).round()))
                for other in store:
                    if other[:3]==key0 and (store[other]['lo']<=lo+.004).all() and (store[other]['hi']>=hi-.004).all():key=other;break
                if key not in store:store[key]=dict(lo=lo,hi=hi,rate=rate,part=part)
            for k in f:part.tile[k]=key
    def source(s,path):
        if path not in s.size:s.size[path]=cv2.imread(path,cv2.IMREAD_UNCHANGED).shape[0]*1.
        return s.size[path]
    def pack(s):
        fit=lambda t,z:tuple(np.maximum(2,np.ceil((t['hi']-t['lo'])*t['rate']*z)).astype(int)+2*PAD)
        for z in np.arange(1.5,.2,-.01):
            boxes={k:fit(t,z) for k,t in s.tiles.items()};s.sheets={};bad=False
            for kind,tiles in s.skins.items():
                inner={k:fit(t,z) for k,t in tiles.items()};best=None
                for w in range(max(b[0] for b in inner.values()),700,4):
                    q=skyline(inner,w,4000)
                    if q and (best is None or w*q[1]<best[0]):best=(w*q[1],w,q)
                _,w,(at,h)=best;s.sheets[kind]=(w,h)
                for k,t in tiles.items():t['at']=at[k]+PAD;t['size']=np.array(inner[k])-2*PAD
                for n in range(len(FACES[kind])):boxes[(kind,n)]=(w,h)
            q=skyline(boxes,s.w,s.h)
            if q is None:continue
            for k,t in s.tiles.items():t['at']=q[0][k]+PAD;t['size']=np.array(boxes[k])-2*PAD
            s.face={kind:[q[0][(kind,n)] for n in range(len(FACES[kind]))] for kind in FACES}
            print('atlas scale %.2f'%z,'skin sheets',s.sheets);return
        raise SystemExit('atlas too small')
    def paint(s):
        colour=np.full((s.h,s.w,3),.18);normal=np.zeros((s.h,s.w,3));normal[...]=[.5,.5,1];alpha=np.ones((s.h,s.w))
        def sample(im,t):
            w,h=t['size'];ih,iw=im.shape[:2]
            px=(np.arange(-PAD,w+PAD)+.5)/w;py=(np.arange(-PAD,h+PAD)+.5)/h
            u=(t['lo'][0]+px*(t['hi'][0]-t['lo'][0]))%1;v=(1-(t['hi'][1]-py*(t['hi'][1]-t['lo'][1])))%1
            ratio=max(1,(t['hi'][0]-t['lo'][0])*iw/w)
            src=cv2.GaussianBlur(im,(0,0),ratio*.36) if ratio>1.2 else im
            gx,gy=np.meshgrid((u*iw-.5).astype(np.float32),(v*ih-.5).astype(np.float32))
            return cv2.remap(src.astype(np.float32),gx,gy,cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
        used=np.zeros((s.h,s.w),np.uint8)
        def put(to,im,t,at):
            x,y=at-PAD;w,h=t['size']+2*PAD;to[y:y+h,x:x+w]=sample(im,t)
        looks={}
        for key,t in s.tiles.items():
            part=t['part'];k=(part.image[0],part.look)
            if k not in looks:looks[k]=atlasLook(part)
            im,al=looks[k];put(colour,im,t,t['at'])
            if al is not None:
                put(alpha,al,t,t['at'])
                # The distance to the edge, within five texels of it. The
                # shader breaks the edge into strands with it.
                x,y=t['at']-PAD;w,h=t['size']+2*PAD;cut_=(alpha[y:y+h,x:x+w]>.5).astype(np.uint8)
                if 0<cut_.mean()<1:
                    far=lambda m:cv2.distanceTransform(m,cv2.DIST_L2,5)
                    alpha[y:y+h,x:x+w]=np.clip(.5+(far(cut_)-far(1-cut_))/10,0,1)
            if part.normal:put(normal,cv2.imread(part.normal)[...,::-1]/255.,t,t['at'])
        for kind,tiles in s.skins.items():
            cheeks=next(t for k,t in tiles.items() if k[0]=='face' and t['hi'][0]>.9)
            for (name,tone,_),at in zip(FACES[kind],s.face[kind]):
                im=(cv2.imread(glob.glob(str(PACKS/'skins'/name/'*diffuse*'))[0])[...,::-1]/255.)**2.2
                # Match the photograph to a living tone, measured on the cheeks.
                patch=np.vstack([im[int(2048*(1-v))-40:int(2048*(1-v))+40,1740:1800].reshape(-1,3) for v in (.40,.565)])
                im=im*np.array(tone)/np.median(patch,axis=0)
                n=[f[0] for f in FACES[kind]].index(name);grey=.3 if 'old' in name else .032
                hair_=np.array([grey,grey*(.92 if grey>.1 else .62),grey*(.8 if grey>.1 else .38)])
                for mask,much in ((brows(kind,[1,5,9,3,8,12,4,10][n] if kind=='man' else [2,6,7,11,4,2,6][n]),.92),(brows(kind,1+n%4,'eyelashes/eyelashes%02d'),.6 if kind=='man' else .9)):
                    im=im+(np.minimum(im,hair_)-im)*np.clip(cv2.GaussianBlur(mask,(0,0),1.6)*1.7,0,1)[...,None]*much
                rough=beard(kind)
                for t in tiles.values():
                    put(colour,im,t,at+t['at']);put(alpha,1-.8*rough,t,at+t['at'])
        # The pictures have a background around each panel, which would show as a
        # bright thread along the seams. Spread the panels over it and the gaps.
        for part in s.parts:
            if part.region==SKIN:continue
            for t in s.map(part)*[s.w,s.h]:cv2.fillConvexPoly(used,np.round((t-.5)*16).astype(np.int32),1,shift=4)
        inner=cv2.erode(used,np.ones((3,3),np.uint8));l=cv2.connectedComponents(used)[1];thin=np.bincount(l.ravel(),inner.ravel())==0
        solid=(inner>0)|(thin[l]&(used>0))
        for kind in FACES:
            for x,y in s.face[kind]:w,h=s.sheets[kind];solid[y:y+h,x:x+w]=True
        gap=tuple(distance_transform_edt(~solid,return_distances=False,return_indices=True))
        for kind in FACES:
            for x,y in s.face[kind]:w,h=s.sheets[kind];used[y:y+h,x:x+w]=1
        return colour[gap],np.where(used>0,alpha,1),normal[gap]
    def map(s,part):
        """New coordinates for every corner of a part. Skin uses the first face."""
        c=part.UV[part.FT].copy();skin=part.region==SKIN;base=s.face[part.kind][0] if skin else np.zeros(2)
        for k,key in enumerate(part.tile):
            t=(s.skins[part.kind] if skin else s.tiles)[key]
            c[k]=(base+t['at']+np.c_[(c[k][:,0]-t['lo'][0])/(t['hi'][0]-t['lo'][0]),(t['hi'][1]-c[k][:,1])/(t['hi'][1]-t['lo'][1])]*t['size'])/[s.w,s.h]
        return c

def beard(kind):
    """Where a beard grows, over the layout of the skin."""
    out=np.zeros((2048,2048),np.float32)
    if kind!='man':return out
    body=PLAIN[kind];x,y,z=abs(body.V[:,0]),body.V[:,1],body.V[:,2]
    line=7.72+.42*smooth(.5,.95,x)            # from the corner of the mouth up to the ear
    cheek=smooth(.24,-.2,y-line)*smooth(6.9,7.26,y)*smooth(.25,.5,z)
    burns=smooth(.62,.78,x)*smooth(.98,.8,z)*smooth(.42,.56,z)*smooth(8.3,8.1,y)*smooth(7.4,7.6,y)
    lip=smooth(.42,.32,x)*smooth(7.71,7.75,y)*smooth(7.9,7.84,y)*smooth(1.1,1.3,z)
    bare=np.exp(-(x/.27)**4-((y-7.63)/.085)**4)*smooth(1.1,1.3,z)
    much=np.clip(np.maximum(np.maximum(cheek,burns),lip)*(1-bare),0,1);much[body.weights[:,bone('head')]+body.weights[:,bone('chest')]<.7]=0
    for f,ft in zip(body.F,body.FT):
        m=much[f]
        if m.max()<.01:continue
        t=body.UV[ft]*[2048,-2048]+[0,2048]
        x0,y0=np.floor(t.min(0)).astype(int)-1;x1,y1=np.ceil(t.max(0)).astype(int)+2
        if max(x1-x0,y1-y0)>200:continue
        gx,gy=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5);a,b,c=t
        det=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
        if abs(det)<1e-9:continue
        u=((b[1]-c[1])*(gx-c[0])+(c[0]-b[0])*(gy-c[1]))/det;v=((c[1]-a[1])*(gx-c[0])+(a[0]-c[0])*(gy-c[1]))/det;w=1-u-v
        on=(u>-.05)&(v>-.05)&(w>-.05);box=out[y0:y1,x0:x1]
        box[on]=np.maximum(box[on],(u*m[0]+v*m[1]+w*m[2])[on])
    return np.clip(cv2.GaussianBlur(out,(0,0),4),0,1)

def brows(kind,n,what='eyebrows/eyebrow%03d'):
    """How much of each texel of a skin lies under the brows or lashes of the pack."""
    d=PACKS/(what%n);V,UV,F,FT=load(glob.glob(str(d/'*.obj'))[0]);im=cv2.imread(glob.glob(str(d/'*.png'))[0],-1);H,W=im.shape[:2]
    E,_,_,_=load(str(PACKS/'eyes/low-poly/low-poly.obj'));old=np.array([(E[E[:,0]>0][:,0].max()+E[E[:,0]>0][:,0].min())/2,(E[:,1].max()+E[:,1].min())/2,0]);body=PLAIN[kind]
    new=np.array([.317,8.152,0]) if kind=='man' else np.array([.31,6.75,0]);k=new[0]/old[0]
    P=V.copy();P[:,0]=np.sign(V[:,0])*(new[0]+(abs(V[:,0])-old[0])*k);P[:,1]=new[1]+(V[:,1]-old[1])*k*(1 if 'lash' in what else .66 if kind=='man' else .78);y=new[1]
    # Drop each point straight back on to the face.
    near=(body.V[body.F].mean(1)[:,1]>y-.6)&(body.V[body.F].mean(1)[:,1]<y+.8)&(body.V[body.F].mean(1)[:,2]>.6);T,TT=body.V[body.F[near]],body.FT[near]
    a,b,c=T[:,0],T[:,1],T[:,2];det=(b[:,1]-c[:,1])*(a[:,0]-c[:,0])+(c[:,0]-b[:,0])*(a[:,1]-c[:,1]);uv=np.zeros((len(P),2))
    for i,q in enumerate(P):
        with np.errstate(all='ignore'):
            u=((b[:,1]-c[:,1])*(q[0]-c[:,0])+(c[:,0]-b[:,0])*(q[1]-c[:,1]))/det;v=((c[:,1]-a[:,1])*(q[0]-c[:,0])+(a[:,0]-c[:,0])*(q[1]-c[:,1]))/det
        w=np.c_[u,v,1-u-v];z=np.where((w>-.02).all(1),(w*T[:,:,2]).sum(1),-9);j=int(np.nanargmax(z));uv[i]=w[j]@body.UV[TT[j]]
    out=np.zeros((2048,2048),np.float32)
    for f,ft in zip(F,FT):
        to=(uv[f]*[2048,-2048]+[0,2048]).astype(np.float32);frm=(UV[ft]*[W,-H]+[0,H]).astype(np.float32)
        if np.ptp(to,0).max()>200:continue
        x0,y0=np.floor(to.min(0)).astype(int)-1;x1,y1=np.ceil(to.max(0)).astype(int)+2
        M=cv2.getAffineTransform(frm,to-np.array([x0,y0],np.float32));w,h=x1-x0,y1-y0
        got=cv2.warpAffine(im[...,3].astype(np.float32)/255,M,(int(w),int(h)),flags=cv2.INTER_AREA);mask=np.zeros((h,w),np.uint8);cv2.fillConvexPoly(mask,np.round(to-[x0,y0]).astype(np.int32),1)
        out[y0:y1,x0:x1]=np.maximum(out[y0:y1,x0:x1],got*mask)
    return out
PLAIN={}

def skin(body,covers,bare,locks):
    p=Part(body.V,body.UV,body.F,body.FT,SKIN,(glob.glob(str(PACKS/'skins/young_caucasian_male/*diffuse*'))[0],None),look='photo',name='skin')
    p.weights=body.weights
    # Leave out the sockets, the mouth and whatever cloth covers.
    c=p.UV[p.FT].mean(1);inside=((c[:,0]<.16)&(c[:,1]>.54)&(c[:,1]<.64))|((c[:,0]>.75)&(c[:,1]<.15))
    p.keep(~inside);peel(p,covers,least=80)
    neck=body.joint['neck'][1];y=p.V[p.F].mean(1)[:,1];x=np.abs(p.V[p.F].mean(1)[:,0])
    # The pieces overlap by a strip, since each is simplified on its own.
    arms=p.weights[p.F].mean(1)[:,[bone(b) for b in ('palm+','palm-','fore+','fore-','twist+','twist-','upper+','upper-')]].sum(1)
    face=(y>neck-.4)&(x<1.7)&(arms<.5);hand=(arms>.35)&~face;low=body.joint['hip'][1];chest=(y>(neck-2.6 if bare!='dress' else low))&(y<neck-.1)&(arms<.55);leg=y<=low-1.2
    # Skin under the hair becomes a layer of hair, so that no scalp shows
    # where the locks are thinned out.
    parts=[]
    if locks:
        V0=p.V.copy();under=(hidden(p,locks,1.8)|(p.V[:,1]>body.spec['top']-.5))&(p.V[:,1]>neck+.4)
        for _ in range(2):   # keep clear of the hairline
            open_=~under[p.F].all(1);edge=np.zeros(len(under),bool);edge[p.F[open_]]=True;under&=~edge
        crown=under[p.F].all(1)
        image=cv2.imread(locks[0].image[0],cv2.IMREAD_UNCHANGED);a=cv2.GaussianBlur(image[...,3].astype(np.float32),(0,0),12);at=np.unravel_index(a.argmax(),a.shape)
        h,w=a.shape;q=p.normals();V=p.V+q*.035;uv=np.c_[at[1]/w+(V[:,0])*.02,1-at[0]/h+(V[:,2]-.4)*.02]
        cap_=Part(V,uv,p.F[crown],p.F[crown],HAIR,locks[0].image,look='hair',density=60,budget=(170,60,26),name='scalp',alpha=True);cap_.weights=p.weights;parts.append(cap_)
        # Next to it single hairs grow from the skin, fewer and fewer.
        roots=np.zeros(len(V0),bool);roots[p.F[crown]]=True
        if roots.any():p.growth=1-smooth(.06,.34,cKDTree(V0[roots]).query(p.V)[0])
        p.keep(~crown);face,hand,chest,leg=(m[~crown] for m in (face,hand,chest,leg));y=y[~crown]
    e,m=(np.array([.317,8.152,1.38]),np.array([0,7.63,1.5])) if body.kind=='man' else (np.array([.31,6.75,1.2]),np.array([0,6.24,1.32]))
    focus=[e,e*[-1,1,1],m]
    for name,mask,density,budget in (('face',face,760,(1650,300,64)),('chest',chest,150,(240,60,14)),('hands',hand,250,(900,190,36)),('legs',leg,150,(420,120,30))):
        if name=='legs' and not bare:continue
        if mask.sum()<20:continue
        q=Part(p.V,p.UV,p.F[mask],p.FT[mask],SKIN,p.image,look='photo',density=density,budget=budget,name=name,focus=focus if name=='face' else []);q.weights=p.weights;q.whole=body.FT;q.growth=p.growth if name=='face' else None;parts.append(q)
    return parts

def place(part,frm,to):
    """Move hats, hair, shoes or glasses from the box they fit to another."""
    frm,to=np.array(frm,float),np.array(to,float)
    part.V=(part.V-frm[0])/(frm[1]-frm[0])*(to[1]-to[0])+to[0];return part

def warp(part,b,**p):
    """Change the build of a person together with everything they wear."""
    V=part.V;j=b.joint;W=part.weights;y0=b.spec['waist'];torso=W[:,[bone(k) for k in ('chest','pelvis','thigh+','thigh-')]].sum(1)
    head=smooth(j['neck'][1]-.1,j['neck'][1]+.75,V[:,1]);x,y,z=V.T.copy()
    belly=p.get('belly',0)*np.exp(-((y-y0+.35)/1.75)**2)*torso
    ahead=smooth(-.5,1.2,z)
    x=x*(1+.3*belly);z=z+belly*(1.05*ahead*np.exp(-(x/1.9)**2)-.16*(1-ahead))
    hips=p.get('hips',0)*np.exp(-((y-j['hip'][1]-.2)/1.5)**2)*torso
    x=x*(1+.16*hips);z=z-hips*.26*(1-ahead)
    legs=p.get('legs',0)*smooth(j['hip'][1]+.4,j['hip'][1]-1.2,y)*smooth(j['ankle'][1]+.2,j['ankle'][1]+2.5,y)
    cx=np.sign(x)*np.interp(y,[j['ankle'][1],j['knee'][1],j['hip'][1]],[j['ankle'][0],j['knee'][0],j['hip'][0]])
    x=cx+(x-cx)*(1+.14*legs);z=.25+(z-.25)*(1+.14*legs)
    # The face: width, length, jaw, nose and brow, about the skull.
    c=j['skull'];up=(y-c[1])
    jaw=smooth(c[1]+.35,c[1]-.45,y)
    x=x*(1+head*(p.get('wide',0)+p.get('jaw',0)*jaw))
    y=y+head*p.get('long',0)*up
    front=smooth(c[2]+.75,c[2]+1.15,z)*np.exp(-(x/.2)**2)
    z=z+head*p.get('nose',0)*front*np.exp(-((y-c[1]-.28)/.2)**2)
    z=z+head*p.get('chin',0)*smooth(c[2]+.4,c[2]+.95,z)*smooth(c[1]-.05,c[1]-.35,y)
    neck=np.exp(-((y-j['neck'][1]-.15)/.45)**2)*p.get('neck',0)*(1-np.clip(W[:,bone('head')]*0,0,1))
    near=np.exp(-(x/1.0)**4)
    x=x*(1+neck*near);z=.35+(z-.35)*(1+neck*near)
    # A little smile, and eyes set closer or wider.
    mouth=c[1]+(.08 if b.kind=='man' else .19)
    y=y+p.get('smile',0)*np.exp(-((np.abs(x)-.27)/.13)**2-((y-mouth)/.2)**2)*smooth(c[2]+.4,c[2]+.8,z)
    x=x*(1+head*p.get('eyes',0)*np.exp(-((y-c[1]-.6)/.22)**2)*smooth(c[2]+.3,c[2]+.7,z))
    z=z+head*p.get('brow',0)*smooth(c[2]+.4,c[2]+.95,z)*np.exp(-((y-c[1]-.82)/.13)**2)
    part.V=np.c_[x,y,z]

FOOT={'man':([1.4,-8.35,-.55],[2.6,-7.2,2.28]),'woman':([1.27,-8.32,-.24],[2.23,-7.42,2.04])}
def shoes(body,name,**k):
    p=garment('clothes/'+name,SHOE,density=260,budget=(420,130,30),**k)
    if body.kind=='woman' and name.startswith('shoes'):
        lo,hi=map(np.array,FOOT['man']);a,b=map(np.array,FOOT['woman']);s=np.sign(p.V[:,:1]);q=p.V*np.c_[s,s*0+1,s*0+1]
        q=(q-lo)/(hi-lo)*(b-a)+a;p.V=q*np.c_[s,s*0+1,s*0+1]
    return p

def cap(body):
    """A plain baseball cap: a crown of six panels and a curved peak."""
    eye=8.15 if body.kind=='man' else 6.745;top=body.spec['top'];V=body.V
    ring=V[(abs(V[:,1]-eye-.45)<.12)&(abs(V[:,0])<1.2)];lo,hi=ring[:,2].min(),ring[:,2].max();rx=ring[:,0].max()+.1;rz=(hi-lo)/2+.12;c=(hi+lo)/2-.02
    n=36;P=[];F=[];band=lambda z:eye+.42+.15*(z-c)/rz;crown=top+.17
    rows=np.r_[0,.05,np.linspace(.14,1,9)]
    for t in rows:
        q=t*np.pi/2;rad=np.cos(q)**.62;h=np.sin(q)**.86
        for a in np.arange(n)*2*np.pi/n:
            f=max(0,np.cos(a));x=rx*rad*np.sin(a);z=c+rz*rad*np.cos(a)*(1+.03*f*np.sin(2*q));y0=band(c+rz*np.cos(a))
            P.append([x,y0+(crown-y0)*h,z])
    for k in range(len(rows)-1):
        for a in range(n):
            i,j=k*n+a,k*n+(a+1)%n;F+=[[i,j,i+n],[j,j+n,i+n]]
    Q=[];G=[];U=np.linspace(-1,1,17)
    for v in np.linspace(0,1,5):
        for u in np.sign(U)*abs(U)**.8:
            a=u*1.2;z=c+rz*np.cos(a);reach=.86*(1-abs(u)**3.2)**.62
            # The drop follows the reach, so that both ends close on the band.
            far=v*reach/.86
            Q.append([rx*np.sin(a)*(1+.012*(1-v)),band(z)+.045-.13*far-.09*far*far-.3*u*u*far,z-.025+reach*v])
    for i in range(4*17):
        if i%17<16:G+=[[i,i+17,i+1],[i+1,i+17,i+18]]
    top_=len(P)
    for q,h in ((1,0),(.96,.028),(.6,.05),(0,.058)):   # the covered button
        for a in np.arange(n)*2*np.pi/n:P.append([.085*q*np.sin(a),crown-.012+h,c+.085*q*np.cos(a)])
    for k in range(3):
        for a in range(n):
            i,j=top_+k*n+a,top_+k*n+(a+1)%n;F+=[[i,j,i+n],[j,j+n,i+n]]
    cloth=garment('clothes/namuhekam_male_polo_shirt',CAP).image[0]
    make=lambda V,F,name,budget:Part(np.array(V),np.full((1,2),.5),np.array(F),np.zeros_like(F),CAP,(cloth,None),look='plain',density=60,budget=budget,name=name)
    return [make(P,F,'cap',(700,190,40)),make(Q,G,'peak',(128,56,16))]

def polo(body):
    """The shirt, then its collar, buttons and hem, which are never thinned out."""
    whole=raised(suit('namuhekam_male_polo_shirt',None,SHIRT,look='plain',**TOP),.34);clear(whole,body.V,body.normals(),.05)
    l=pieces(whole.F,len(whole.V))[whole.F[:,0]];out=[]
    for name,which,budget in (('polo',[1],TOP['budget']),('collar',[0],(600,150,40)),('buttons',[3,4],(24,0,0)),('band',[2],(600,100,30))):
        q=copy.deepcopy(whole);q.keep(np.isin(l,which));q.name=name;q.budget=budget;q.loose=False;q.trim=name!='polo'
        if name=='collar':q.region=COLLAR
        out.append(q)
    return out

def glasses(body):
    """Plain sunglasses: two bowed lenses, a bridge and two temples."""
    e=np.array([.317,8.15,1.5]) if body.kind=='man' else np.array([.31,6.745,1.31]);wide=.79 if body.kind=='man' else .75
    V=[];F=[]
    def strip(rows):
        k=len(V);n=len(rows[0])
        for row in rows:V.extend(row)
        for i in range(len(rows)-1):
            for t in range(n-1):a=k+i*n+t;F.extend([[a,a+1,a+n],[a+1,a+n+1,a+n]])
    bow=lambda x,y:[x,y,e[2]+.07-.52*max(0,abs(x)-.05)**2]
    for side in (1,-1):
        rows=[]
        for r in (0,.55,1):
            rows.append([bow(side*(e[0]+.035+.275*r*np.sign(np.cos(t))*abs(np.cos(t))**.7),e[1]-.02+.185*r*np.sign(np.sin(t))*abs(np.sin(t))**.75*(1+.12*np.cos(t))) for t in np.linspace(0,2*np.pi,15)])
        strip(rows)
        back=np.linspace(0,1,4);strip([[[side*(wide*(.8+.2*min(1,2.5*q))),e[1]+.11-.05*q+d,e[2]-.12-q*1.02] for q in back] for d in (.035,-.035)])
    strip([[bow(x,e[1]+.09+d) for x in (-.09,0,.09)] for d in (.03,-.03)])
    V=np.array(V,float);F=np.array(F)
    # The middle of a lens is a point, whose inner triangles have no area.
    a=V[F];F=F[np.linalg.norm(np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]),axis=1)>1e-9]
    p=Part(V,np.full((1,2),.5),F,np.zeros_like(F),GLASSES,(str(PACKS/'clothes/spamrakuen_tbm_glasses_frames_01/TBM_Glasses_Frames_01.png'),None),look='photo',density=300,budget=(130,50,0),name='glasses')
    return p

def hair(body,name,density=420,**k):
    p=garment('hair/'+name,HAIR,look='hair',alpha=True,density=density,budget=k.pop('budget',(620,170,44)))
    p.V=p.V+k.get('at',[0,0,0])
    if k.get('scale'):c=np.array([0,body.joint['skull'][1]+.8,.45]);p.V=c+(p.V-c)*k['scale']
    return p

suit=lambda n,only,region,**k:garment('clothes/'+n,region,only=only,**k)
jeans=lambda look='denim',**k:suit('male_casualsuit06',[1],TROUSERS,fits=True,look=look,density=230,budget=(760,210,56),**k)
ladies=lambda look='denim',**k:suit('female_casualsuit01',[1],TROUSERS,look=look,density=230,budget=(700,200,56),**k)
TOP=dict(density=260,budget=(1300,330,90))
def cast():
    man,woman=Body('man'),Body('woman');out=[];PLAIN.update(man=man,woman=woman)
    def person(name,body,top,legs,feet,locks,build={},bare=False):
        layers=[feet,legs,*top] if legs else [feet,*top];N=body.normals()
        for p in layers[1:]:
            if p.loose and not p.trim:clear(p,body.V,N,.05)
        if legs:
            for p in top:
                if not p.trim:clear(legs,p.V,p.normals(),.07,.5,-1)
        for p in layers:body.fit(p)
        # Cloth hides cloth. Work from the outside in.
        for i in range(len(layers)-1):
            over=[p for p in layers[i+1:] if not p.trim]
            if over:peel(layers[i],over,reach=1.1,tuck=.03,rings=2)
        parts=[*skin(body,layers,bare,locks),*layers,eyes(body,'brown'),*locks,*cap(body),glasses(body)]
        for p in parts:
            if p.weights is None:body.fit(p,False)
            if p.region in(HAIR,CAP,GLASSES,EYE):
                W=np.zeros_like(p.weights);W[:,1]=1
                if p.region==HAIR:   # Long hair rests on the shoulders.
                    low=smooth(body.joint['neck'][1]+.35,body.joint['neck'][1]-1.2,p.V[:,1])*.75;W[:,1]-=low;W[:,0]=low
                p.weights=W
            warp(p,body,**build)
        for p in locks:
            # Locks thin out towards the open edges of their mesh.
            e=np.sort(np.vstack([p.F[:,[0,1]],p.F[:,[1,2]],p.F[:,[2,0]]]),1);u,k=np.unique(e,axis=0,return_counts=True);rim=u[k==1]
            t=np.linspace(0,1,5)[:,None,None];line=(p.V[rim[:,0]]*(1-t)+p.V[rim[:,1]]*t).reshape(-1,3)
            p.growth=smooth(0,.13,cKDTree(line).query(p.V)[0]) if len(rim) else None
        out.append(dict(name=name,body=body,parts=parts,build=build))
    shorts=lambda p,b,y:cut(p,y,.17,[b.joint['knee'][0],0,.2])
    person('tee',man,[suit('male_casualsuit06',[0],SHIRT,fits=True,look='plain',**TOP)],jeans(),shoes(man,'shoes05',look='soft'),[hair(man,'short02')],dict(long=.05,nose=.05,jaw=-.05,smile=.07,brow=.03))
    person('jacket',man,[suit('male_casualsuit05',[2],FIXED,fits=True,look='photo',density=230,budget=(260,70,20)),suit('male_casualsuit05',[0,1],SHIRT,fits=True,look='soft',**TOP)],jeans(),shoes(man,'shoes01',look='soft'),[hair(man,'short01')],dict(belly=.32,wide=.06,jaw=.12,neck=.1,nose=.13,smile=.05,brow=.05,chin=-.03))
    person('polo',man,polo(man),jeans('soft'),shoes(man,'shoes05',look='soft'),[hair(man,'short04',at=[0,.955,0])],dict(belly=.55,hips=.2,jaw=.09,neck=.1,long=-.05,nose=.04,smile=.1,eyes=.05,chin=.06))
    person('shirt',man,[suit('male_casualsuit03',[0],SHIRT,fits=True,look='plain',**TOP)],jeans('soft'),shoes(man,'shoes01',look='soft'),[hair(man,'short02')],dict(wide=.06,nose=-.09,long=-.03,jaw=.02,smile=.08,brow=-.05,eyes=.06))
    person('shorts',man,polo(man),shorts(jeans('soft'),man,-2.75),shoes(man,'shoes05',look='soft'),[hair(man,'short01',scale=.965)],dict(wide=.03,nose=-.05,jaw=.06,chin=.05,smile=.09,long=.03),True)
    person('sweater',man,[hem(cut(garment('clothes/toigo_fisherman_sweater',SHIRT,look='soft',**TOP),1.42),2.8,1.4,1.05)],jeans('soft'),shoes(man,'shoes01',look='soft'),[hair(man,'short04',at=[0,.955,0],scale=1.03)],dict(belly=.85,hips=.3,legs=.35,wide=.1,jaw=.14,neck=.16,nose=.02,smile=.06,long=-.03))
    person('ponytail',woman,[suit('female_casualsuit01',[0],SHIRT,look='plain',**TOP)],ladies(),shoes(woman,'shoes05',look='soft'),[hair(woman,'ponytail01',budget=(900,240,56))],dict(long=.03,smile=.09,nose=-.02))
    person('skort',woman,[suit('female_casualsuit02',[2],SHIRT,look='plain',**TOP)],shorts(ladies('soft'),woman,-2.35),shoes(woman,'shoes05',look='soft'),[hair(woman,'toigo_blunt_bob')],dict(wide=.05,nose=-.06,jaw=.03,smile=.09,eyes=.05),True)
    person('dress',woman,[suit('toigo_shift_dress',None,SHIRT,look='soft',density=230,budget=(1300,340,96))],None,shoes(woman,'toigo_ballet_flats',look='plain'),[hair(woman,'long01')],dict(hips=.3,wide=.03,smile=.08,nose=-.03,jaw=.03),'dress')
    person('blouse',woman,[hem(suit('female_elegantsuit01',[1],SHIRT,look='plain',**TOP),1.8,.5,.75)],ladies('soft'),shoes(woman,'toigo_ballet_flats',look='plain'),[hair(woman,'toigo_curled_under_bob')],dict(belly=.35,hips=.45,legs=.25,wide=.06,jaw=.1,neck=.08,smile=.08,nose=.04),True)
    return out

def skeleton(body,build):
    b=body.spec;foot=-8.35 if body.kind=='man' else -8.32;k=b['stature']/(b['top']-foot+.0)
    f=lambda v:[round(float(c),4) for c in np.array([v[0]*k,(v[1]-foot)*k,v[2]*k])]
    j={n:f(v) for n,v in body.joint.items()}
    j['thumb']=[round(float(v),4) for v in body.thumb]
    j['waist']=f([0,b['waist'],.25])
    return j,k,foot

def even(p,reach=.12):
    """Normals of the centimetre of cloth around each vertex. The folds modelled
    along seams are thinner than a pixel, and would glitter."""
    a=p.V[p.F];c=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]);T=np.vstack([a.mean(1),*[a[:,k]*.6+a.mean(1)*.4 for k in range(3)]]);A=np.vstack([c]*4)
    near=cKDTree(T).query_ball_point(p.V,reach);own=p.normals();out=own.copy()
    for i,j in enumerate(near):
        if len(j)<3:continue
        n=A[j];d=np.linalg.norm(T[j]-p.V[i],axis=1);w=np.exp(-(d/reach*1.6)**2);m=unit((n*w[:,None]).sum(0))
        for _ in range(2):m=unit((n*(w*(n@m>0))[:,None]).sum(0))
        out[i]=m
    return out

def main():
    WORK.mkdir(parents=True,exist_ok=True);people=cast();atlas=Atlas(2048,2048)
    for q in people:
        q['joints'],k,foot=skeleton(q['body'],q['build'])
        for p in q['parts']:p.scale=k;atlas.add(p,q['body'].kind)
    atlas.pack();colour,alpha,normal=atlas.paint()
    enc=lambda a:(np.clip(a,0,1)*255+.5).astype(np.uint8)
    cv2.imwrite(str(WORK/'cast-albedo.png'),np.dstack([enc(colour**(1/2.2))[...,::-1],enc(alpha)]))
    cv2.imwrite(str(WORK/'cast-normal.png'),enc(normal)[...,::-1])
    head=[];blob=bytearray()
    for q in people:
        k,foot=q['parts'][0].scale,skeleton(q['body'],q['build'])[2];entry=dict(name=q['name'],woman=q['body'].kind=='woman',joints=q['joints'],parts=[])
        for p in q['parts']:
            if not len(p.F):continue
            uv=(p.local[p.F] if p.region==EYE else atlas.map(p)).reshape(-1,2);vid=p.F.reshape(-1);n=even(p) if p.region in(SHIRT,TROUSERS) and not p.trim else p.normals()
            key=np.c_[vid,np.round(uv*65535)].astype(np.int64);_,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True)
            v=vid[first];w=p.weights[v];order=np.argsort(-w,1)[:,:4];top=np.take_along_axis(w,order,1);top/=top.sum(1,keepdims=True)
            P=(p.V[v]-[0,foot,0])*k
            rows=np.c_[P,n[v],uv[first],order,top,np.full(len(v),float(p.region!=SKIN)) if p.growth is None else p.growth[v]].astype(np.float32);index=inv.reshape(-1).astype(np.uint32)
            entry['parts'].append(dict(name=p.name,region=p.region,vertices=len(rows),indices=len(index),budget=p.budget,focus=[[float(v) for v in (np.array(f)-[0,foot,0])*k] for f in p.focus],at=len(blob)));blob+=rows.tobytes()+index.tobytes()
        print(q['name'],[(p['name'],p['indices']//3) for p in entry['parts']]);head.append(entry)
    (WORK/'cast-full.bin').write_bytes(bytes(blob));(WORK/'cast-full.json').write_text(json.dumps(dict(people=head,faces={kind:[dict(tone=tone,hair=hair,
        at=[round(float(v),6) for v in (atlas.face[kind][n]-atlas.face[kind][0])/[atlas.w,atlas.h]]) for n,(_,tone,hair) in enumerate(FACES[kind])] for kind in FACES})))
main()
