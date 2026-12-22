// The hand as one volume. Palm, thumb pad and digits are separate meshes, but
// skin runs over all of them without a crease. Each part has a signed
// distance in millimetres. A smooth union joins them, and every vertex of the
// meshes moves on to that union, so all grips keep the same topology.
const {abs,max,min,sqrt}=Math
const fade=(t,a,b)=>{const x=min(1,max(0,(t-a)/(b-a)));return x*x*(3-2*x)}
const power=2/.79

// A field writes its value and gradient to `out` as [d,x,y,z,t], where t is
// how far along a digit the nearest point lies.
export function ellipsoid(cx,cy,cz,rx,ry,rz){
  const small=min(rx,ry,rz)
  return (x,y,z,out)=>{
    const a=(x-cx)/rx,b=(y-cy)/ry,c=(z-cz)/rz
    const u=abs(a)**(power-1),v=abs(b)**(power-1),w=abs(c)**(power-1)
    const sum=u*abs(a)+v*abs(b)+w*abs(c)
    if(sum<1e-5){out[0]=-small;out[1]=1;out[2]=out[3]=0;return}
    const g=sum**(1/power),k=g/sum
    const gx=k*u*Math.sign(a)/rx,gy=k*v*Math.sign(b)/ry,gz=k*w*Math.sign(c)/rz
    const slope=sqrt(gx*gx+gy*gy+gz*gz)||1
    out[0]=max(-small,(g-1)/slope)
    out[1]=gx/slope;out[2]=gy/slope;out[3]=gz/slope
  }
}

export function chain(points,radii,along=points.map((_,i)=>i/(points.length-1))){
  const n=points.length
  const flat=new Float64Array(n*5)
  let mx=0,my=0,mz=0,reach=0
  points.forEach(([x,y,z],i)=>{
    flat.set([x,y,z,radii[i],along[i]],5*i)
    mx+=x/n;my+=y/n;mz+=z/n
  })
  points.forEach(([x,y,z],i)=>{reach=max(reach,Math.hypot(x-mx,y-my,z-mz)+radii[i])})
  return (x,y,z,out,far=Infinity)=>{
    const away=Math.hypot(x-mx,y-my,z-mz)-reach
    if(away>far){
      out[0]=away;out[1]=out[2]=0;out[3]=1;out[4]=1
      return
    }
    let best=Infinity,qx=0,qy=0,qz=0,qt=0,length=1
    for(let i=0;i<n-1;i++){
      const o=5*i
      const ax=flat[o],ay=flat[o+1],az=flat[o+2]
      const ex=flat[o+5]-ax,ey=flat[o+6]-ay,ez=flat[o+7]-az
      const px=x-ax,py=y-ay,pz=z-az
      const t=min(1,max(0,(px*ex+py*ey+pz*ez)/(ex*ex+ey*ey+ez*ez||1)))
      const dx=px-t*ex,dy=py-t*ey,dz=pz-t*ez
      const l=sqrt(dx*dx+dy*dy+dz*dz),d=l-flat[o+3]-t*(flat[o+8]-flat[o+3])
      if(d<best){best=d;qx=dx;qy=dy;qz=dz;length=l;qt=flat[o+4]+t*(flat[o+9]-flat[o+4])}
    }
    out[0]=best;out[4]=qt
    if(length<1e-6){out[1]=1;out[2]=out[3]=0}
    else{out[1]=qx/length;out[2]=qy/length;out[3]=qz/length}
  }
}

// Polynomial smooth minimum of two fields. The joint is `k` wide and rises
// a quarter of that above the crease.
export function join(a,b,k,out=a){
  const h=min(1,max(0,.5+.5*(b[0]-a[0])/k)),g=1-h
  const d=b[0]*g+a[0]*h-k*h*g
  for(let i=1;i<4;i++)out[i]=b[i]*g+a[i]*h
  out[0]=d
  return out
}

const A=new Float64Array(5),B=new Float64Array(5),C=new Float64Array(5),D=new Float64Array(5)

// `body` parts melt into each other. Digits join the body at their root, and
// only touch it, and one another, farther out.
export function handField({body,fingers=[],thumb=null}){
  return (x,y,z,out)=>{
    body[0].field(x,y,z,A)
    for(let i=1;i<body.length;i++){
      body[i].field(x,y,z,D)
      join(A,D,body[i].soft)
    }
    out.set(A)
    if(thumb){
      B.set(A)
      thumb(x,y,z,D,24)
      join(B,D,12-10.4*fade(D[4],.2,.5))
    }
    if(fingers.length){
      C[0]=1e3
      let root=0,near=1e3
      for(const finger of fingers){
        finger(x,y,z,D,24)
        if(D[0]<near){near=D[0];root=D[4]}
        if(C[0]>=1e3)C.set(D)
        else join(C,D,2.2)
      }
      join(out,C,9.5-8*fade(root,.13,.36))
    }
    if(thumb)join(out,B,1.4)
  }
}

// Move the vertices of one part on to the union. Relief that belongs to the
// part itself stays. What lies deep inside another part stays hidden there.
export function settle(geo,own,field,clear=0){
  const {position,normal,color}=geo.attributes
  const a=new Float64Array(5),b=new Float64Array(5)
  for(let i=0;i<position.count;i++){
    const x0=position.getX(i)*1000,y0=position.getY(i)*1000,z0=position.getZ(i)*1000
    own(x0,y0,z0,a)
    field(x0,y0,z0,b)
    const depth=a[0]-b[0]
    if(depth<.02)continue
    const goal=a[0]-depth*fade(depth,6,14)
    let x=x0,y=y0,z=z0
    for(let step=0;step<6;step++){
      const miss=goal-b[0],slope=b[1]*b[1]+b[2]*b[2]+b[3]*b[3]
      if(abs(miss)<.01||slope<.04)break
      const s=max(-4,min(4,miss/slope))
      x+=s*b[1];y+=s*b[2];z+=s*b[3]
      field(x,y,z,b)
    }
    // The hollow for the handle stays as wide as the digits had left it.
    const from=Math.hypot(x0,z0),to=Math.hypot(x,z),least=min(from,clear)
    if(to<least&&to>1e-6){x*=least/to;z*=least/to}
    position.setXYZ(i,x*.001,y*.001,z*.001)
    const nx=normal.getX(i)+b[1]-a[1],ny=normal.getY(i)+b[2]-a[2],nz=normal.getZ(i)+b[3]-a[3]
    const l=Math.hypot(nx,ny,nz)
    if(l>.05)normal.setXYZ(i,nx/l,ny/l,nz/l)
    if(color){
      const shade=1-.14*fade(depth,.2,3)
      color.setXYZ(i,color.getX(i)*shade,color.getY(i)*shade,color.getZ(i)*shade)
    }
  }
  return geo
}
