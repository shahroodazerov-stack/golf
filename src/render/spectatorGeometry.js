import {portraitFace,portraitHand} from './spectatorPortrait.js'
import * as T from 'three'
import {smooth} from '../game/physics.js'
import {shoulderX,shoulderY,elbowY,wristY,armZ} from './spectatorMotion.js'

export const surface={
  shirt:0,hip:1,skin:2,shoe:3,hair:4,leg:5,cap:6,face:7,neck:8,
  forearm:9,sleeve:10,skirt:11,thigh:12,tail:13,collar:14,phone:15,
  mouth:16,eye:17,glasses:18,locks:19,band:20
}
// Shin and thigh, or sleeve and forearm, meet in a shared ring of separate
// vertices. Give both sides one normal so the light runs across the joint.
function joinNormals(geometry){
  const {position,normal,region}=geometry.attributes,rings=new Map()
  const joined=[surface.leg,surface.thigh,surface.sleeve,surface.forearm,surface.skin]
  for(let i=0;i<position.count;i++){
    if(!joined.includes(region.getX(i)))continue
    const key=[position.getX(i),position.getY(i),position.getZ(i)].map(v=>Math.round(v*1e5)).join()
    if(!rings.has(key))rings.set(key,[])
    rings.get(key).push(i)
  }
  const sum=new T.Vector3()
  for(const ids of rings.values()){
    if(ids.length<2)continue
    sum.set(0,0,0)
    for(const i of ids)sum.add({x:normal.getX(i),y:normal.getY(i),z:normal.getZ(i)})
    if(sum.lengthSq()<1e-6)continue
    sum.normalize()
    for(const i of ids)normal.setXYZ(i,sum.x,sum.y,sum.z)
  }
}

const fixed=[-1,-1,0],chest=[0,0,0],head=[1,1,0]
const fullTemplates=new WeakMap(),coarseTemplates=new WeakMap()

// Rings that close to a point leave slivers which cover no pixel.
function solid(points,faces){
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),kept=[]
  for(let i=0;i<faces.length;i+=3){
    const [p,q,r]=[a,b,c].map((v,k)=>v.fromArray(points,3*faces[i+k]))
    if(q.sub(p).cross(r.sub(p)).lengthSq()>4e-9)kept.push(faces[i],faces[i+1],faces[i+2])
  }
  return kept
}

// Use the MakeHuman facial geometry at all three resolutions. Build
// continuous clothing panels and arm rings in the bind pose so sleeve,
// shorts and belt edges stay on a seam as the elbows and wrists move.
// A coarse figure keeps every garment and joint with three rows each and
// the fewest sides that still make a tube. It serves people a few dozen
// pixels tall, whose triangles would otherwise be finer than the pixels.
export function spectatorGeometry(data,coarse=false){
  const templates=coarse?coarseTemplates:fullTemplates
  if(templates.has(data))return templates.get(data).clone()
  const portrait=!!data.vertices,close=portrait || data.f.length>3000
  const points=[],bind=[],regions=[],details=[],faces=[]
  function vertex(part,joint,x,y,z,ao=1,dx=0,dz=0){
    const id=regions.length
    points.push(x,y,z)
    regions.push(part)
    bind.push(...joint)
    details.push(ao,dx,dz)
    return id
  }

  // Sections run from ankle to crown. Each specifies the height, radii,
  // centre, ambient occlusion and optional changes in width and depth.
  function panel(part,count,rows,bone,shape){
    const first=regions.length
    if(coarse&&rows.length>3)rows=[rows[0],rows[rows.length>>1],rows.at(-1)]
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
  const sides=coarse?4:portrait?16:close?12:6,limb=coarse?4:close?8:5,facet=coarse?.085:.038
  // The lens under the stand sees bare legs from a metre away.
  const near=!!data.footwear,legs=near?10:limb

  if(portrait){
    portraitFace(surface,head,data,vertex,faces)
  }else{
    // On the distant mesh collapse details smaller than one pixel at a
    // typical 40 px spectator height. Preserve nose, cheek and jaw contours.
    const ids=new Map()
    for(let i=0;i<data.f.length;i+=3){
      const tri=data.f.slice(i,i+3)
      if(tri.some(k=>data.v[k*3+1]<1.548))continue
      const face=tri.map(k=>{
        const [x,y,z]=data.v.slice(k*3,k*3+3)
        const id=close?k:[x,y,z].map(v=>Math.round(v/facet)).join(',')
        if(!ids.has(id))ids.set(id,vertex(surface.face,head,x,y,z,.76+.24*smooth(1.565,1.678,y)))
        return ids.get(id)
      })
      if(new Set(face).size===3)faces.push(...face)
    }
  }
  panel(surface.neck,limb,[
    [1.478,.081,.077,0,.02,.42],
    [1.568,.056,.065,0,.024,.74],
    [1.642,.061,.083,0,.041,.67]
  ],y=>[0,1,smooth(1.505,1.613,y)])
  panel(surface.hair,sides,portrait?[
    [1.668,.077,.095,0,.04,.66],
    [1.7,.085,.118,0,.052,.84],
    [1.768,.09,.121,0,.053,.97],
    [1.803,.082,.107,0,.05,1.02],
    [1.836,.055,.071,0,.047,1.04],
    [1.852,.001,.001,0,.04]
  ]:[
    [1.673,.086,.103,0,.035,.61],
    [1.756,.095,.124,0,.047,.95],
    [1.804,.073,.088,0,.047,1.08],
    ...(close?[[1.826,.042,.054,0,.047,1.04]]:[]),
    [1.833,.001,.001,0,.039]
  ],head,(p,s,c,j)=>{
    if(portrait && j<2){
      const front=smooth(.17,.89,c),rear=Math.max(0,-c)
      p[1]+=(j===0?.078:.055)*front-.045*rear
      p[2]+=j===0?.018*front:.006*front
      p[0]+=.004*s
    }else if(j===0){
      p[1]+=.073*Math.max(c,0)-.061*Math.max(-c,0)
      p[2]+=.023*Math.max(c,0)
    }
  })
  if(portrait){
    // The ends dip over the nape. The smaller panels frame the temples
    // and meet the back panel under the crown.
    panel(surface.locks,14,[
      [1.421,.079,.031,0,-.113,.77],
      [1.467,.106,.049,0,-.102,.85],
      [1.578,.097,.058,0,-.068,.92],
      [1.676,.089,.061,0,-.023,.88],
      [1.744,.078,.068,0,-.002]
    ],head,(p,s,c,j)=>{
      p[1]+=j===0?.015*Math.sin(15*s):0
      p[2]+=.026*s*s
    })
    for(const side of [-1,1])panel(surface.hair,6,[
      [1.672,.004,.012,side*.079,.063,.7],
      [1.726,.011,.048,side*.081,.063,.9],
      [1.763,.014,.048,side*.073,.064]
    ],head)
  }
  panel(surface.tail,close?8:5,[
    [1.456,.025,.018,0,-.134,.62],
    [1.548,.057,.036,0,-.126,.81],
    [1.652,.044,.049,0,-.087,.74],
    [1.72,.054,.065,0,-.039,.92]
  ],head)
  panel(surface.cap,sides,[
    [1.726,.098,.124,0,.048,.73],
    ...(close?[[1.767,.099,.129,0,.047]]:[]),
    [1.806,.081,.102,0,.047],
    ...(close?[[1.832,.052,.061,0,.047]]:[]),
    [1.841,.001,.001,0,.044]
  ],head,(p,s,c,j)=>{p[1]+=(j===0?.009:.003)*c})
  panel(surface.cap,sides,[
    [1.736,.001,.001,0,.166,.45],
    ...(close?[[1.74,.094,.091,0,.166,.71]]:[]),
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
    ...(close?[[1.069,.171,.128,0,.016,.86,-.011,-.011]]:[]),
    [1.114,.161,.125,0,.015,.92,-.018,-.014],
    ...(close?[[1.163,.164,.127,0,.021,.82,-.021,-.018]]:[]),
    [1.23,.167,.129,0,.027,.94,-.021,-.009],
    [1.359,.19,.14,0,.025,1,-.009,.015],
    [1.453,.216,.119,0,.022,1,-.008,-.003],
    [1.504,.189,.103,0,.014,1],
    [1.544,.059,.071,0,.015,.75]
  ],spine,folds)
  if(portrait)panel(surface.collar,sides,[
    [1.519,.136,.116,0,.022,.8],
    [1.526,.117,.108,0,.023,.98],
    [1.548,.078,.089,0,.02,1.11],
    [1.556,.071,.082,0,.02,.95],
    [1.554,.054,.067,0,.022,.58]
  ],chest,(p,s,c,j)=>{
    // The front panels fold out over the chest, framing the placket.
    const front=smooth(.13,.9,c)
    const tip=smooth(.64,.92,c)*(1-smooth(.92,1,c))
    p[1]-=front*[.024,.021,.017,.014,.013][j]+tip*.024*(1-.23*j)
    p[2]+=front*[.008,.011,.016,.013,.009][j]+.004*tip-.041*smooth(.94,1,c)
  })
  else if(close)panel(surface.collar,sides,[
    [1.506,.113,.118,0,.013,.7],
    [1.527,.093,.101,0,.017,1.05],
    [1.565,.075,.083,0,.016,.8]
  ],chest,(p,s,c,j)=>{
    if(c>.6)p[1]-=.073*(.36+Math.abs(s))*(1-.27*j)
  })
  panel(surface.hip,sides,[
    [.924,.187,.135,0,-.005,.81,.017,.008],
    [1.031,.162,.119,0,.016,.8,-.002,-.009]
  ],fixed)
  panel(surface.skirt,sides,[
    [.636,.246,.192,0,.014,.79,.016,.016],
    ...(close?[[.689,.237,.185,0,.012,.91,.014,.014]]:[]),
    [.921,.201,.151,0,-.006,.96,.017,.008],
    [1.031,.162,.119,0,.016,.85,.001,-.009]
  ],fixed,folds)

  for(const side of [1,-1]){
    const knee=[.562,.073,.089,.11*side,.023,.82,-.008,-.007]
    panel(surface.leg,legs,[
      [.077,.046,.052,.124*side,.007,.52,-.004,-.004],
      ...(close?[[.162,.043,.055,.123*side,.002,.74,-.005,-.003]]:[]),
      [.344,.061,.079,.116*side,-.01,.97,-.006,-.006],
      [.496,.059,.071,.114*side,.024,.8,-.005,-.005],
      knee
    ],fixed)
    panel(surface.thigh,legs,[
      knee,
      ...(close?[[.693,.083,.094,.106*side,.019,.91]]:[]),
      [.811,.095,.115,.098*side,.002,.82],
      [.924,.187,.135,0,-.005,.81,.017,.008]
    ],fixed,(p,s,c,j,i)=>{
      // Change each thigh from a full ellipse to one half of the
      // waistband, closing the inseam without a separate pelvic shell.
      if(p[1]!==.924)return
      const k=(legs+1+side*i)%legs
      const a=k*Math.PI/(legs-2)
      const dx=k===legs-1?0:side*Math.sin(a),dz=k===legs-1?0:Math.cos(a)
      p[0]=.187*dx
      p[2]=-.005+.135*dz
      p[4]=.017*dx
      p[5]=.008*dz
    })
    const sole=regions.length
    if(data.footwear){
      // The replay lens passes just below the front row. Roll the toe
      // upward from a flat tread into the leather and ankle cuff.
      const x=side*.131
      panel(surface.shoe,20,[
        [.01,.001,.001,x,.072,.55],
        [.01,.034,.083,x,.072,.55],
        [.01,.059,.144,x,.072,.55],
        [.017,.063,.147,x,.072,.82],
        [.029,.064,.147,x,.072,.91],
        [.034,.062,.146,x,.072,.71],
        [.061,.062,.144,x,.072,.88],
        [.081,.058,.135,x,.063,1.03],
        [.111,.053,.081,x,.018,.96],
        [.123,.049,.066,x,.01,.78],
        [.119,.042,.052,x,.005,.42],
        [.169,.044,.055,x,.004,.74]
      ],fixed,(p,s,c,j)=>{
        p[0]=x+(p[0]-x)*(1+.361*c*c)*(1+.116*c)+side*.214*(p[2]-.04)
        // The tread stays flat under the foot and rolls up at the toe.
        if(j<=5)p[1]+=.019*Math.max(0,c)**4*[0,.1,1,1,1,1][j]
        if(j===7 || j===8)p[1]-=.019*Math.max(0,c)
        if(j>8)p[1]+=.005*c
      })
    }else panel(surface.shoe,limb,[
      [.012,.061,.143,.133*side,.069,.39],
      ...(close?[[.035,.066,.151,.133*side,.069,.8]]:[]),
      [.078,.062,.141,.132*side,.062,.95],
      [.127,.044,.059,.124*side,.011,.74]
    ],fixed,(p,s,c,j)=>{
      p[0]+=side*.115*(p[2]-.06)
      if(p[1]===.078)p[1]-=.021*c
    })
    if(close && !data.footwear)for(let k=1;k<limb-1;k++)faces.push(sole,sole+k+1,sole+k)

    const cx=side*shoulderX,upper=side>0?2:5
    const arm=y=>portrait && y>shoulderY
      ?[upper,0,.53*smooth(shoulderY,shoulderY+.06,y)]
      :[upper,upper+1,smooth(elbowY+.071,elbowY-.066,y)]
    const hand=y=>[upper+1,upper+2,smooth(wristY,wristY-.048,y)]
    const cuff=[wristY,.032,.037,cx,armZ,.76,-.004,-.003]
    const seam=[1.259,.057,.061,cx,armZ,.72,-.008,-.007]
    panel(surface.sleeve,limb,[
      seam,
      ...(close?[[1.268,.064,.069,cx,armZ,.93,-.008,-.009]]:[]),
      [1.425,.073,.084,cx,armZ,1,-.009,-.008],
      [shoulderY+.018,.061,.071,cx,armZ,1,-.008,-.006],
      ...(portrait?[
        [shoulderY+.046,.041,.046,cx-.017*side,armZ,.98],
        [shoulderY+.053,.008,.01,cx-.039*side,armZ]
      ]:[[shoulderY+.052,.024,.029,cx,armZ,.97]])
    ],arm)
    panel(surface.forearm,limb,[
      cuff,
      ...(close?[[1.022,.044,.052,cx,armZ,1,-.006,-.006]]:[]),
      [elbowY-.058,.051,.058,cx,armZ,.97,-.006,-.006],
      [elbowY,.046,.051,cx,armZ,.76,-.006,-.005],
      ...(close?[[elbowY+.056,.055,.059,cx,armZ,.94,-.006,-.007]]:[]),
      seam
    ],arm)
    if(portrait){
      portraitHand(panel,surface.skin,hand,cx,side,cuff)
      if(side===-1)panel(surface.band,8,[
        [wristY+.015,.034,.041,cx,armZ],
        [wristY+.019,.038,.045,cx,armZ],
        [wristY+.044,.038,.045,cx,armZ],
        [wristY+.048,.034,.041,cx,armZ]
      ],arm)
    }else{
      panel(surface.skin,close?8:5,[
        [wristY-.169,.006,.014,cx-.015*side,armZ,.71],
        ...(close?[[wristY-.149,.011,.031,cx-.009*side,armZ,.83]]:[]),
        [wristY-.117,.015,.041,cx-.003*side,armZ,.93],
        [wristY-.067,.023,.047,cx,armZ,1],
        cuff
      ],hand)
      if(close)panel(surface.skin,5,[
        [wristY-.107,.005,.009,cx-.024*side,armZ+.051,.82],
        [wristY-.071,.013,.017,cx-.019*side,armZ+.044,1],
        [wristY-.014,.013,.012,cx-.013*side,armZ+.021,.91]
      ],hand)
    }
    if(side===1)panel(surface.phone,4,[
      [wristY-.139,.047,.009,cx-.052,armZ+.019],
      [wristY+.009,.047,.009,cx-.052,armZ+.019]
    ],[upper+2,upper+2,0])
  }

  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('rig',new T.Float32BufferAttribute(bind,3))
  geometry.setAttribute('region',new T.Float32BufferAttribute(regions,1))
  geometry.setAttribute('detail',new T.Float32BufferAttribute(details,3))
  geometry.setIndex(coarse?solid(points,faces):faces)
  geometry.computeVertexNormals()
  if(portrait)joinNormals(geometry)
  templates.set(data,geometry)
  return geometry.clone()
}
