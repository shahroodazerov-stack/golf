import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {mesh} from './common.js'
import {panel,surface,hide} from './needlework.js'

const V=(...p)=>new T.Vector3(...p)
// How deep a golfer's weight sets the cleats, in metres.
export const BITE=.0065
const up=V(0,1,0)
const {PI,sin,cos,abs,pow}=Math
const fade=(x,a,b)=>T.MathUtils.smoothstep(x,a,b)
const bell=x=>Math.exp(-x*x)

// The heel and forefoot share one last. The toe sweeps inwards, with
// room for the big toe. q runs from the back of the heel to the tip.
function last(q,side){
  const arch=bell((q-.36)/.147)
  const toe=fade(q,.815,1)
  const fore=bell((q-.716)/.231)
  const radius=pow(Math.max(0,1-pow(abs(2*q-1),3.3)),.47)
  const width=radius*(.052-.009*arch+.008*fore)
  const center=side*(.004*arch-.006*bell((q-.86)/.184))
  const z=-.081+.285*q
  const edge=-.052+.0046*arch+.011*toe
  return {width,center,z,edge,arch,toe}
}

function vamp(u,q,side){
  const {width,center,z,edge}=last(q,side)
  const a=(u-.5)*PI
  const rise=pow(Math.max(0,cos(a)),.79)
  const heel=.102-.023*(1-fade(q,.07,.32))-.064*fade(q,.30,.70)-
    .007*fade(q,.782,.985)+.0038*bell((q-.676)/.147)
  const height=heel*Math.sqrt((1-Math.exp(-37*q))*(1-Math.exp(-21*(1-q))))
  const roll=1-.165*rise*(1-fade(q,.29,.72))
  const x=center+width*sin(a)*roll
  return [x,edge+rise*height,z]
}

function upper(side,caddie){
  const upper=panel(24,42,(u,v)=>{
    const q=.5-.5*cos(PI*v)
    const [x,y,z]=vamp(u,q,side)
    return [x,y,z,.76+.24*sin(u*PI)]
  },true)
  const leather=hide(new T.MeshStandardMaterial({
    color:caddie?0x29272a:0x1b1917,roughness:.47,vertexColors:true
  }),'golfer-shoe',{size:.09,depth:.5,shade:`
    float q=(rest.z+.081)/.285;
    float panel=abs(cut.x-.5);
    float tip=abs(q-.696-.14*panel*panel);
    float heel=abs(q-.19+.17*panel);
    float seam=abs(panel-.156-.075*smoothstep(.35,.65,q));
    float border=min(tip,min(heel,seam+.2*smoothstep(.53,.64,q)));
    float stitch=step(.48,fract((cut.x+cut.y)*37.));
    diffuseColor.rgb*=1.-.27*(1.-smoothstep(.003,.01,border));
    diffuseColor.rgb*=1.+.54*stitch*(1.-smoothstep(.001,.004,abs(border-.014)));
    diffuseColor.rgb*=.97+.11*smoothstep(.69,.72,q);
    diffuseColor.rgb*=mix(.62,1.,smoothstep(-.056,-.012,rest.y));
  `})
  return [upper,leather]
}

function laces(side){
  const parts=[]
  for(let i=0;i<5;i++)for(const s of [-1,1]){
    const knots=[]
    for(let j=0;j<=6;j++){
      const t=j/6
      const q=.35+.046*i+.046*t
      const u=.5+s*(.145-.036*i/5)*(2*t-1)
      const [x,y,z]=vamp(u,q,side)
      knots.push(V(x,y+.0008+(.0024+.0012*s)*sin(PI*t),z))
    }
    parts.push(new T.TubeGeometry(new T.CatmullRomCurve3(knots),8,.00165,6))
  }
  return mergeGeometries(parts)
}

// One continuous perimeter wraps over the edge, down the welt and back
// underneath the shoe. The bottom row joins at the centre of the sole.
function outsole(side){
  const layers=[
    [0,0,.63],[1,0,.66],[1.035,-.002,.76],[1.042,-.005,.84],
    [1.04,-.007,.73],[1.037,-.008,.45],[1.028,-.016,.47],[.989,-.019,.54],
    [.866,-.019,.45],[.7,-.017,.36],[.56,-.016,.32],[0,-.015,.4]
  ]
  return panel(64,layers.length-1,(u,v)=>{
    const [r,drop,tone]=layers[Math.round(v*(layers.length-1))]
    const a=u*2*PI
    const q=.5+.5*cos(a)
    const {width,center,z,edge}=last(q,side)
    const x=center+Math.sign(sin(a))*width
    return [r*x,-.052+r*(edge+.052)+drop,.062+(z-.062)*Math.min(r,1.014),tone]
  },true)
}

function cleats(side){
  const pieces=[]
  for(const q of [.133,.265,.605,.806])for(const s of [-1,1]){
    const {center,z,edge}=last(q,side)
    const x=center+s*(q<.4?.028:.032)
    // Short six-lobed rubber cleats on a common contact plane.
    const rows=[[.011,edge-.012,.46],[.013,-.073,.68],[.012,-.077,1],
      [.009,-.078,.98],[.006,-.076,.54],[0,-.076,.52]]
    pieces.push(panel(18,rows.length-1,(u,v)=>{
      const [radius,y,tone]=rows[Math.round(v*(rows.length-1))]
      const a=u*2*PI,r=radius*(.87+.13*cos(6*a))
      return [x+r*sin(a),y,z+r*cos(a),tone]
    },true))
  }
  return mergeGeometries(pieces)
}

export function shoes(bone,side,caddie){
  const [vamp,leather]=upper(side,caddie)
  mesh(bone,vamp,leather)
  mesh(bone,laces(side),new T.MeshStandardMaterial({color:0x47474b,roughness:.92}))
  const sole=outsole(side),studs=cleats(side)
  const rubber=new T.MeshStandardMaterial({
    color:caddie?0xe2e1da:0x525359,roughness:.76,vertexColors:true
  })
  mesh(bone,sole,surface(rubber,'golfer-sole',`
    float tread=abs(fract(39.*rest.z+16.*abs(rest.x)+.5)-.5);
    float base=smoothstep(.55,.68,cut.y);
    diffuseColor.rgb*=1.-.35*base*(1.-smoothstep(.014,.115,tread));
    // The leaves around the sole keep the light from its foot.
    diffuseColor.rgb*=mix(.32,1.,smoothstep(-.076,-.046,rest.y));
  `))
  mesh(bone,studs,new T.MeshStandardMaterial({
    color:0xbcb9b3,roughness:.68,vertexColors:true
  }))
  // Only bottom and rim vertices can be support points during a heel
  // lift. Cache them in ankle space once, independently of the camera.
  const contacts=[]
  for(const g of [sole,studs]){
    const {position}=g.attributes
    for(let i=0;i<position.count;i++){
      const p=V().fromBufferAttribute(position,i)
      if(p.y<-.0779||p.z>.172||p.z<-.065)contacts.push(p)
    }
  }
  return contacts
}

// Work in local space so the golfer's root scale and yaw are respected.
// Match a tangent plane centred between the cleats, or at the toe when
// pivoting. Keep the support point fixed while rotating the shoe onto it.
export function plantFoot(course,root,ankle,rotation,contacts,lift,stepping){
  const {scale,position,quaternion}=root
  const pivot=V(0,-.078,.06+.145*fade(lift,0,.18)).applyQuaternion(rotation)
  const center=pivot.clone().add(ankle).multiply(scale).applyQuaternion(quaternion).add(position)
  const {x,z}=center,d=.075
  const h=course.height(x,z)
  const dx=(course.height(x+d,z)-course.height(x-d,z))/(2*d)
  const dz=(course.height(x,z+d)-course.height(x,z-d))/(2*d)
  if(!Number.isFinite(h+dx+dz))return
  const normal=V(-dx,1,-dz).applyQuaternion(quaternion.clone().invert()).multiply(scale).normalize()
  const tilt=new T.Quaternion().setFromUnitVectors(up,normal)
  const axis=up.clone().applyQuaternion(rotation.clone().invert())
  let bottom=Infinity
  for(const point of contacts)bottom=Math.min(bottom,point.dot(axis))
  // A step says how high the sole is. A measured pose only lifts the ankle.
  const air=Number(stepping)===stepping?stepping:stepping?Math.max(0,ankle.y+bottom):0
  const placed=pivot.clone().applyQuaternion(tilt)
  ankle.x+=pivot.x-placed.x
  ankle.z+=pivot.z-placed.z
  // The cleats bite until the sole rests on the turf. On its toe the shoe
  // has little more than leather to press with.
  const bite=BITE*(1-.62*fade(lift,0,.42))
  ankle.y=(h-bite-position.y)/scale.y-placed.y+(pivot.y-bottom)/normal.y+air
  rotation.premultiply(tilt)
}
