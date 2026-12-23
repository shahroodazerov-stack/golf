import {BufferAttribute,BufferGeometry,MathUtils,MeshStandardMaterial,Vector3} from 'three'
import {bareLeg} from './portrait.js'
import {panel,woven} from './needlework.js'

// The caddie wears shorts. The figure has no legs of its own under its
// clothes, so these are modelled from the knee to the ankle.
const V=(...p)=>new Vector3(...p)
const fade=(a,b,t)=>MathUtils.smoothstep(t,a,b)
const HEM=.578

// Height, half the width, how far the front and the back stand from the
// middle of the bone, and how far the middle lies to the outside.
const rings=[
  [.055,.0325,.036,.046,0],[.1,.0325,.034,.045,.001],[.15,.0325,.034,.04,0],[.2,.0365,.0365,.046,0],
  [.26,.0435,.041,.057,.001],[.32,.0505,.0445,.068,.002],[.38,.0545,.046,.0735,.003],[.43,.0545,.046,.07,.002],
  [.475,.051,.0475,.06,0],[.51,.0505,.0535,.0535,0],[.54,.0525,.0575,.0525,-.001],[.575,.0555,.0565,.055,0],
  [.63,.0605,.0595,.061,.001],[.7,.0665,.066,.068,.002]
]
function ring(y){
  let i=0
  while(i<rings.length-2&&y>rings[i+1][0])i++
  const at=k=>rings[Math.min(rings.length-1,Math.max(0,k))],[p,q,r,s]=[at(i-1),at(i),at(i+1),at(i+2)]
  const t=(y-q[0])/(r[0]-q[0])
  return [1,2,3,4].map(k=>.5*(2*q[k]+t*(r[k]-p[k]+t*(2*p[k]-5*q[k]+4*r[k]-s[k]+t*(3*q[k]-p[k]-3*r[k]+s[k])))))
}

function skinned(geo,rig,side){
  const {position}=geo.attributes,[thigh,shin,foot]=['thigh','shin','foot'].map(n=>rig.names.indexOf(n+side))
  const index=new Uint8Array(4*position.count),weight=new Float32Array(4*position.count)
  for(let i=0;i<position.count;i++){
    const y=position.getY(i),up=fade(.485,.585,y),down=.8*(1-fade(.05,.115,y))
    index.set([shin,thigh,foot,0],4*i)
    weight.set([1-up-down,up,down,0],4*i)
  }
  geo.setAttribute('skinIndex',new BufferAttribute(index,4))
  geo.setAttribute('skinWeight',new BufferAttribute(weight,4))
  geo.deleteAttribute('color')
  return geo
}

function tube(rig,side,from,to,rows,shape){
  const cols=44,sign=side==='L'?1:-1
  const pivot=name=>V(...rig.pivots[rig.names.indexOf(name+side)])
  const hip=pivot('thigh'),knee=pivot('shin'),foot=pivot('foot')
  const geo=panel(cols,rows,(u,v)=>{
    const y=from+(to-from)*v,a=2*Math.PI*u,c=y>knee.y?knee.clone().lerp(hip,(y-knee.y)/(hip.y-knee.y)):foot.clone().lerp(knee,(y-foot.y)/(knee.y-foot.y))
    const [w,front,back,out]=ring(y),cos=Math.cos(a),sin=Math.sin(a),turned=a>Math.PI?a-2*Math.PI:a
    const bump=(at,high,far)=>Math.exp(-(((y-at)/high)**2)-(turned/far)**2)
    let x=w*sin,z=(cos>0?front:back)*cos
    // The two heads of the calf: the inner one hangs lower.
    const calf=fade(.24,.36,y)*(1-fade(.42,.5,y))*fade(.2,.8,-cos)
    z-=.0035*calf*Math.cos(3*a)*(1+.4*sin*sign)
    // The shin is an edge under the skin, and the kneecap stands out.
    z+=.003*fade(.12,.2,y)*(1-fade(.42,.48,y))*Math.exp(-((turned/.42)**2))
    z+=.0065*bump(.53,.026,.5)
    z-=.004*Math.exp(-(((y-.487)/.014)**2))*Math.max(0,cos)**3
    // Ankle bones.
    x+=Math.sign(sin)*.0065*Math.exp(-(((y-(sin*sign>0?.083:.093))/.014)**2)-((Math.abs(cos)-.05)/.3)**2)
    const p=shape?shape(x,y,z,a):[x,y,z]
    // Out of the way of the cloth above the hem.
    const slim=1-.55*fade(HEM,HEM+.05,y)
    return [c.x+sign*out+p[0]*slim,p[1],c.z-.004+p[2]*slim]
  })
  const {normal}=geo.attributes,n=V(),m=V()
  for(let i=0;i<normal.count;i+=cols+1){
    n.fromBufferAttribute(normal,i).add(m.fromBufferAttribute(normal,i+cols)).normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
    normal.setXYZ(i+cols,n.x,n.y,n.z)
  }
  return skinned(geo,rig,side)
}

function join(list){
  const out=new BufferGeometry(),index=[]
  let base=0
  for(const g of list){for(const i of g.index.array)index.push(base+i);base+=g.attributes.position.count}
  for(const [name,{array,itemSize}] of Object.entries(list[0].attributes)){
    const all=new array.constructor(base*itemSize)
    let at=0
    for(const g of list){all.set(g.attributes[name].array,at);at+=g.attributes[name].array.length}
    out.setAttribute(name,new BufferAttribute(all,itemSize))
  }
  return out.setIndex(index)
}

// Cut the trousers off above the knee and open the legs.
function shorts(pants,rig){
  const geo=pants.clone(),from=pants.attributes.position
  geo.morphTargetsRelative=pants.morphTargetsRelative
  geo.userData=pants.userData
  // The recordings are of long trousers that hang from the knee. A short leg
  // hangs free, so it takes on little of where they moved.
  for(const move of geo.morphAttributes.position??[])for(let i=0;i<move.count;i++){
    const k=.12+.88*fade(HEM,.88,from.getY(i))
    move.setXYZ(i,k*move.getX(i),k*move.getY(i),k*move.getZ(i))
  }
  const {position,skinIndex,skinWeight}=geo.attributes,index=geo.index.array,kept=[]
  for(let i=0;i<index.length;i+=3){
    if([0,1,2].some(k=>position.getY(index[i+k])>HEM))kept.push(index[i],index[i+1],index[i+2])
  }
  geo.setIndex(kept)
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    if(y>.84)continue
    const side=Math.sign(x)||1,axis=side*(.219-.109*y),wide=1-fade(HEM,.84,y)
    position.setXYZ(i,axis+(x-axis)*(1+.15*wide),Math.max(HEM,y),.022+(z-.022)*(1+.13*wide))
    // Below the hem nothing pulls the cloth round the bend of the knee.
    const [thigh,shin]=['thigh','shin'].map(n=>rig.names.indexOf(n+(side>0?'L':'R')))
    for(let j=0;j<4;j++)if(skinIndex.getComponent(i,j)===shin)skinIndex.setComponent(i,j,thigh)
  }
  geo.computeVertexNormals()
  return geo
}

export function caddieLegs({geometry,rig}){
  const sides=['L','R']
  return {
    pants:shorts(geometry.pants,rig),
    legs:join(sides.map(side=>tube(rig,side,.11,.7,56))),
    socks:join(sides.map(side=>tube(rig,side,.045,.142,14,(x,y,z)=>{
      const cuff=.0024+.0012*fade(.112,.116,y)-.004*fade(.1405,.142,y)
      return [x*(1+cuff/.034),y,z*(1+cuff/.04)]
    })))
  }
}
export const legMaterials=tone=>({
  legs:bareLeg(tone),
  socks:woven(new MeshStandardMaterial({color:0xd9d8d2,roughness:.95}),'caddie-socks',{scan:'pique',size:.05,depth:.8,nap:.6,shade:`
    float rib=sin(cut.x*6.2831853*46.);
    diffuseColor.rgb*=1.+.09*rib*smoothstep(.111,.116,rest.y)*(1.-smoothstep(.0008,.003,grainSize()));
    diffuseColor.rgb*=1.-.25*exp(-pow((rest.y-.1125)/.0016,2.));`})
})
