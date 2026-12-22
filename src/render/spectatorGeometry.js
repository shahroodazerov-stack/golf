import * as T from 'three'
import {smooth} from '../game/physics.js'
import {shoulderX,shoulderY,elbowY,wristY,armZ} from './spectatorMotion.js'

export const surface={
  shirt:0,hip:1,skin:2,shoe:3,hair:4,leg:5,cap:6,face:7,neck:8,
  forearm:9,sleeve:10,skirt:11,thigh:12,tail:13,phone:14
}

const fixed=[-1,-1,0],chest=[0,0,0],head=[1,1,0]
const templates=new WeakMap()

// Rings that close to a point leave slivers which cover no pixel.
function solid(points,faces){
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),kept=[]
  for(let i=0;i<faces.length;i+=3){
    const [p,q,r]=[a,b,c].map((v,k)=>v.fromArray(points,3*faces[i+k]))
    if(q.sub(p).cross(r.sub(p)).lengthSq()>4e-9)kept.push(faces[i],faces[i+1],faces[i+2])
  }
  return kept
}

// The plain figure, for people a few dozen pixels tall and shorter, whose
// triangles would otherwise be finer than the pixels. It keeps every garment
// and joint, with three rows each and the fewest sides that make a tube.
// Clothing panels and arm rings are continuous in the bind pose, so that
// sleeve, shorts and belt edges stay on a seam as elbows and wrists move.
export function spectatorGeometry(data){
  if(templates.has(data))return templates.get(data).clone()
  const points=[],bind=[],regions=[],details=[],faces=[]
  function vertex(part,joint,x,y,z,ao=1,dx=0,dz=0){
    const id=regions.length
    points.push(x,y,z)
    regions.push(part)
    bind.push(...joint,part)
    details.push(ao,dx,dz)
    return id
  }

  // Sections run from ankle to crown. Each specifies the height, radii,
  // centre, ambient occlusion and optional changes in width and depth.
  function panel(part,count,rows,bone,shape){
    const first=regions.length
    if(rows.length>3)rows=[rows[0],rows[rows.length>>1],rows.at(-1)]
    for(let j=0;j<rows.length;j++){
      const [y,rx,rz,cx=0,cz=0,ao=1,dx=0,dz=0]=rows[j]
      const joint=typeof bone==='function'?bone(y):bone
      for(let i=0;i<count;i++){
        const phi=i*2*Math.PI/count
        const s=Math.sin(phi),c=Math.cos(phi)
        const p=[cx+rx*s,y,cz+rz*c,ao,dx*s,dz*c]
        if(shape)shape(p,s,c,j,i)
        const k=vertex(part,joint,...p)
        if(j===0)continue
        const next=first+j*count+(i+1)%count
        faces.push(k-count,next-count,next,k-count,next,k)
      }
    }
  }
  const sides=4,facet=.085

  // On the distant mesh collapse details smaller than one pixel at a
  // typical 40 px spectator height. Preserve nose, cheek and jaw contours.
  const ids=new Map()
  for(let i=0;i<data.f.length;i+=3){
    const tri=data.f.slice(i,i+3)
    if(tri.some(k=>data.v[k*3+1]<1.548))continue
    const face=tri.map(k=>{
      const [x,y,z]=data.v.slice(k*3,k*3+3)
      const id=[x,y,z].map(v=>Math.round(v/facet)).join(',')
      if(!ids.has(id))ids.set(id,vertex(surface.face,head,x,y,z,.76+.24*smooth(1.565,1.678,y)))
      return ids.get(id)
    })
    if(new Set(face).size===3)faces.push(...face)
  }
  panel(surface.neck,sides,[
    [1.478,.081,.077,0,.02,.42],
    [1.568,.056,.065,0,.024,.74],
    [1.642,.061,.083,0,.041,.67]
  ],y=>[0,1,smooth(1.505,1.613,y)])
  panel(surface.hair,sides,[
    [1.673,.086,.103,0,.035,.61],
    [1.756,.095,.124,0,.047,.95],
    [1.804,.073,.088,0,.047,1.08],
    [1.833,.001,.001,0,.039]
  ],head,(p,s,c,j)=>{
    if(j===0){
      p[1]+=.073*Math.max(c,0)-.061*Math.max(-c,0)
      p[2]+=.023*Math.max(c,0)
    }
  })
  panel(surface.tail,5,[
    [1.456,.025,.018,0,-.134,.62],
    [1.548,.057,.036,0,-.126,.81],
    [1.652,.044,.049,0,-.087,.74],
    [1.72,.054,.065,0,-.039,.92]
  ],head)
  panel(surface.cap,sides,[
    [1.726,.098,.124,0,.048,.73],
    [1.806,.081,.102,0,.047],
    [1.841,.001,.001,0,.044]
  ],head,(p,s,c,j)=>{p[1]+=(j===0?.009:.003)*c})
  panel(surface.cap,sides,[
    [1.736,.001,.001,0,.166,.45],
    [1.747,.091,.091,0,.166],
    [1.749,.001,.001,0,.166]
  ],head,(p,s,c)=>{p[1]-=.017*s*s+.013*c})

  function folds(p,s,c,j){
    const wave=Math.sin(j*3.9+s*5.1+c*2.4)
    p[2]+=.003*wave
    p[3]*=.96+.04*wave
  }
  const spine=y=>[-1,0,smooth(.98,1.29,y)]
  panel(surface.shirt,sides,[
    [1.018,.163,.123,0,.016,.64,-.004,-.012],
    [1.114,.161,.125,0,.015,.92,-.018,-.014],
    [1.23,.167,.129,0,.027,.94,-.021,-.009],
    [1.359,.19,.14,0,.025,1,-.009,.015],
    [1.453,.216,.119,0,.022,1,-.008,-.003],
    [1.504,.189,.103,0,.014,1],
    [1.544,.059,.071,0,.015,.75]
  ],spine,folds)
  panel(surface.hip,sides,[
    [.924,.187,.135,0,-.005,.81,.017,.008],
    [1.031,.162,.119,0,.016,.8,-.002,-.009]
  ],fixed)
  panel(surface.skirt,sides,[
    [.636,.246,.192,0,.014,.79,.016,.016],
    [.921,.201,.151,0,-.006,.96,.017,.008],
    [1.031,.162,.119,0,.016,.85,.001,-.009]
  ],fixed,folds)

  for(const side of [1,-1]){
    const knee=[.562,.073,.089,.11*side,.023,.82,-.008,-.007]
    panel(surface.leg,sides,[
      [.077,.046,.052,.124*side,.007,.52,-.004,-.004],
      [.344,.061,.079,.116*side,-.01,.97,-.006,-.006],
      [.496,.059,.071,.114*side,.024,.8,-.005,-.005],
      knee
    ],fixed)
    panel(surface.thigh,sides,[
      knee,
      [.811,.095,.115,.098*side,.002,.82],
      [.924,.187,.135,0,-.005,.81,.017,.008]
    ],fixed,(p,s,c,j,i)=>{
      // Change each thigh from a full ellipse to one half of the
      // waistband, closing the inseam without a separate pelvic shell.
      if(p[1]!==.924)return
      const k=(sides+1+side*i)%sides
      const a=k*Math.PI/(sides-2)
      const dx=k===sides-1?0:side*Math.sin(a),dz=k===sides-1?0:Math.cos(a)
      p[0]=.187*dx
      p[2]=-.005+.135*dz
      p[4]=.017*dx
      p[5]=.008*dz
    })
    panel(surface.shoe,sides,[
      [.012,.061,.143,.133*side,.069,.39],
      [.078,.062,.141,.132*side,.062,.95],
      [.127,.044,.059,.124*side,.011,.74]
    ],fixed,(p,s,c,j)=>{
      p[0]+=side*.115*(p[2]-.06)
      if(p[1]===.078)p[1]-=.021*c
    })

    const cx=side*shoulderX,upper=side>0?2:5
    const arm=y=>[upper,upper+1,smooth(elbowY+.071,elbowY-.066,y)]
    const hand=y=>[upper+1,upper+2,smooth(wristY,wristY-.048,y)]
    const cuff=[wristY,.032,.037,cx,armZ,.76,-.004,-.003]
    const seam=[1.259,.057,.061,cx,armZ,.72,-.008,-.007]
    panel(surface.sleeve,sides,[
      seam,
      [1.425,.073,.084,cx,armZ,1,-.009,-.008],
      [shoulderY+.018,.061,.071,cx,armZ,1,-.008,-.006],
      [shoulderY+.052,.024,.029,cx,armZ,.97]
    ],arm)
    panel(surface.forearm,sides,[
      cuff,
      [elbowY-.058,.051,.058,cx,armZ,.97,-.006,-.006],
      [elbowY,.046,.051,cx,armZ,.76,-.006,-.005],
      seam
    ],arm)
    panel(surface.skin,5,[
      [wristY-.169,.006,.014,cx-.015*side,armZ,.71],
      [wristY-.117,.015,.041,cx-.003*side,armZ,.93],
      [wristY-.067,.023,.047,cx,armZ,1],
      cuff
    ],hand)
    if(side===1)panel(surface.phone,4,[
      [wristY-.139,.047,.009,cx-.052,armZ+.019],
      [wristY+.009,.047,.009,cx-.052,armZ+.019]
    ],[upper+2,upper+2,0])
  }

  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('rig',new T.Float32BufferAttribute(bind,4))
  geometry.setAttribute('detail',new T.Float32BufferAttribute(details,3))
  geometry.setIndex(solid(points,faces))
  geometry.computeVertexNormals()
  templates.set(data,geometry)
  return geometry.clone()
}
