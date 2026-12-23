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

// The upper is one piece of leather between the sole and the opening. The
// opening runs from the front of the lacing, up the throat and round behind
// the ankle. s goes round it from the heel (-1) past the toe (0) and back.
const THROAT=.42
function edgeAt(s,side){
  const k=abs(s),a=PI*k*(1.41-.41*k)
  const {width,center,z,edge}=last(.5+.5*cos(a),side)
  return V(center+Math.sign(s)*width,edge,z)
}
function mouthAt(s,side){
  const k=abs(s),t=Math.min(1,k/THROAT),c=Math.max(0,(k-THROAT)/(1-THROAT)),a=PI*c
  const lace=.0052*Math.sqrt(Math.min(1,t*7))+.0105*t
  const half=c?lace*(1-fade(c,0,.36))+.0345*pow(sin(a),.8):lace
  const z=c?-.011+.061*cos(a):.107-.057*t
  // The throat climbs the instep. The collar dips under the ankle bones and
  // comes up again behind the tendon.
  const y=c?.0225-.031*fade(c,0,.52)+.0185*fade(c,.62,1):-.0095+.032*t-.006*t*(1-t)
  return V(Math.sign(s)*half-side*.004*(1-t)*(1-c)+side*.0015,y,z)
}
const ROLL=6
function upperAt(s,t,side,out=V()){
  const k=abs(s),from=edgeAt(s,side),to=mouthAt(s,side)
  const flank=fade(k,.05,.3),back=fade(k,.42,.62)
  // Away from the foot in plan, square to the edge of the sole.
  const d=.01,a=edgeAt(Math.max(-1,s-d),side),b=edgeAt(Math.min(1,s+d),side)
  const away=V(a.z-b.z,0,b.x-a.x)
  if(k>.985)away.set(0,0,-1)
  away.normalize()
  const wall=.021+.013*flank-.012*back,bulge=.0035+.001*back
  const over=.058-.03*flank-.0245*back,drop=.0045+.0015*flank+.009*back
  const p1=from.clone().addScaledVector(away,bulge)
  p1.y+=wall
  const p2=to.clone().addScaledVector(away,over)
  p2.y-=drop
  const i=1-t
  return out.copy(from).multiplyScalar(i*i*i).addScaledVector(p1,3*i*i*t).addScaledVector(p2,3*i*t*t).addScaledVector(to,t*t*t)
}

// The outside of a shoe with its mouth filled up to the ankle, for the cloth
// simulation to rest on.
export function shoeForm(side){
  return sew(panel(72,24,(u,v)=>{
    const s=2*u-1,t=v*24/18
    const p=upperAt(s,Math.min(1,t),side)
    if(t>1)p.lerp(V(side*.0015,.022,.008),Math.min(1,(t-1)*3))
    return p.toArray()
  }),72)
}

// Average the normals where the two ends of a closed piece meet.
function sew(geo,cols){
  const {normal}=geo.attributes,n=V(),m=V()
  for(let i=0;i<normal.count;i+=cols+1){
    n.fromBufferAttribute(normal,i).add(m.fromBufferAttribute(normal,i+cols)).normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
    normal.setXYZ(i+cols,n.x,n.y,n.z)
  }
  return geo
}

function upper(side,caddie){
  const cols=112,rows=26,all=rows+ROLL
  const shell=sew(panel(cols,all,(u,v)=>{
    // More of the columns go to the toe and the throat than to the flanks.
    const w=2*u-1,s=w+.1*sin(PI*w)/PI,j=Math.round(v*all)
    const t=Math.min(1,j/rows)
    const p=upperAt(s,t,side)
    let tone=mix(.7,1,fade(t,0,.14))
    if(j>rows){
      // The collar is padded and rolls over into the shoe. The facings of
      // the throat are only as thick as the leather.
      const k=abs(s),pad=mix(.0011,.0046,fade(k,THROAT-.03,THROAT+.12)),i=j-rows
      const near=upperAt(s,.97,side),along=p.clone().sub(near).normalize()
      const inward=mouthAt(s,side).sub(V(side*.001,0,0)).multiply(V(-1,0,k>THROAT?-1:0))
      inward.z-=k>THROAT?.011:0
      if(k<.02)inward.set(0,0,-1)
      inward.addScaledVector(along,-inward.dot(along)).normalize()
      const a=Math.min(i,4)*PI/4
      p.addScaledVector(along,pad*sin(a)).addScaledVector(inward,pad*(1-cos(a)))
      if(i>4)p.addScaledVector(along,-.008*(i-4)*fade(pad,.0008,.004)-.002*(i-4))
      tone=[1,1,1,.8,.55,.3,.12][i]
    }
    return [p.x,p.y,p.z,tone]
  }),cols)
  const leather=hide(new T.MeshStandardMaterial({
    color:caddie?0x2f2d30:0x191817,roughness:.52,vertexColors:true,side:T.DoubleSide
  }),caddie?'caddie-shoe':'golfer-shoe',{size:.075,depth:.42,
    functions:leatherwork,
    finish:'outgoingLight-=totalSpecular*(.34+.3*(1.-smoothstep(-.05,-.02,rest.y)));',
    shade:`
    // Where on the piece: round the shoe, and up from the sole to the mouth.
    float s=2.*cut.x-1.;
    s+=.1*sin(3.14159265*s)/3.14159265;
    float k=abs(s),t=cut.y*${((rows+ROLL)/rows).toFixed(4)};
    float height=0.,closeup=1.-smoothstep(.0012,.006,grainSize());
    // The facings that carry the eyelets lie on the vamp, the saddle meets the
    // heel counter, and a cap goes over the toe.
    float facing=abs(rest.x)-.0215-.0105*clamp((.107-rest.z)/.057,0.,1.6);
    float vampLine=max(facing,rest.z-.121+12.*rest.x*rest.x);
    float capLine=rest.z-.1605+5.*rest.x*rest.x;
    float counter=rest.z+.03-.55*(rest.y+.05);
    float upperOnly=smoothstep(.05,.09,t)*(1.-smoothstep(.985,1.,t));
    float seams=0.,holes=0.;
    ${[['vampLine','1.'],['-capLine','1.'],['counter','1.']].map(([d,w])=>`{
      float d=${d};
      height+=.0011*(1.-smoothstep(-.0006,.0006,d))*${w}*upperOnly;
      seams+=ridgeline(d-.0004,.0007)*upperOnly;
      float run=dot(rest,vec3(.6,.9,1.))*430.;
      float two=min(abs(d+.0022),abs(d+.0044));
      holes+=(1.-smoothstep(.0002,.0007,two))*smoothstep(.12,.3,abs(fract(run)-.5))*upperOnly;
    }`).join('\n')}
    holes*=1.-smoothstep(.0004,.0014,grainSize());
    height-=.0003*holes;
    // The vamp creases across where the toes bend.
    float flex=smoothstep(.112,.122,rest.z)*(1.-smoothstep(.142,.156,rest.z))*smoothstep(.2,.42,t);
    float side=rest.x>0.?1.:-1.,wander=.0032*sin(rest.x*88.*side+side)+.0014*sin(rest.x*260.+2.*side);
    float wave=0.;
    for(int i=0;i<4;i++){
      // Each one starts and ends somewhere else across the foot.
      float n=float(i),at=.1195+.0083*n+.0016*sin(9.*n+2.*side)+wander*(1.-.2*n)+.004*abs(rest.x)*side;
      float reach=smoothstep(.0,.35,1.-abs(rest.x*side-.012*sin(5.*n+1.3))/(.034+.008*sin(3.*n+side)));
      float d=rest.z-at;
      wave+=reach*(exp(-d*d/.0000075)-1.1*exp(-(d+.0021)*(d+.0021)/.0000026))*(.6+.4*sin(7.*n+side));
    }
    height+=.0006*flex*wave;
    diffuseColor.rgb*=1.-.35*min(1.,seams)-.2*flex*max(0.,-wave);
    diffuseColor.rgb+=.02*holes*(1.-min(1.,seams));
    // The inside of the shoe is lined with cloth.
    diffuseColor.rgb*=mix(1.,.8,smoothstep(1.04,1.1,t));
  `,relief:tilted})
  return [shell,leather]
}
const mix=(a,b,t)=>a+(b-a)*t
const leatherwork=`
  float ridgeline(float d,float width){
    float wide=max(width,.75*fwidth(d)),x=d/wide;
    return exp(-x*x)*width/wide;
  }
`
// Heights in metres tilt the light, as on the clothes.
const tilted=`
  {
    vec3 ds=dFdx(-vViewPosition),dt=dFdy(-vViewPosition);
    vec3 rs=cross(dt,normal),rt=cross(normal,ds);
    float det=dot(ds,rs);
    vec3 tilt=sign(det)*(dFdx(height)*rs+dFdy(height)*rt);
    if(abs(det)>1.e-12)normal=normalize(abs(det)*normal-tilt*closeup);
  }
`

// A padded tongue fills the throat and stands a little above it.
function tongue(side){
  return panel(12,16,(u,v)=>{
    const a=2*u-1,z=mix(.118,.034,v),t=(.107-z)/.057
    const y=-.0095+.032*t-.006*t*(1-t)-.0045+.004*fade(v,.1,.5)+.0035*fade(v,.8,1)
    const half=mix(.013,.0225,fade(v,0,.9))*(1-.35*pow(Math.max(0,(v-.9)/.1),2))
    const round=.0105*a*a*(1+.4*v)
    return [side*.0015-side*.004*(1-Math.min(1,Math.max(0,t)))+half*a,y-round,z-.002*a*a,mix(.6,1,1-pow(abs(a),4))]
  })
}

const PAIRS=5
// Where a lace goes through the facing, a little in from its edge.
function eyelet(i,s,side,lift=0){
  const k=s*(.09+.29*i/(PAIRS-1)),p=upperAt(k,.86,side)
  const e=upperAt(k,.84,side),f=upperAt(k+.02,.86,side)
  const n=e.sub(p).cross(f.sub(p)).normalize()
  if(n.y<0)n.negate()
  return {p:p.addScaledVector(n,lift),n}
}

function laces(side,bow){
  const parts=[]
  // A flat lace is wider than it is thick.
  const strand=(knots,wide=.0024,thick=.0009)=>{
    const curve=new T.CatmullRomCurve3(knots,false,'centripetal'),n=Math.max(12,knots.length*5)
    const flat=V(),dir=V(),p=V(),across=V()
    parts.push(panel(6,n,(u,v)=>{
      curve.getPoint(v,p)
      curve.getTangent(v,dir)
      flat.set(0,1,.55).normalize().addScaledVector(dir,-dir.y*.876-dir.z*.482).normalize()
      across.crossVectors(dir,flat).normalize()
      const a=2*PI*u
      return [p.x+across.x*wide*cos(a)+flat.x*thick*sin(a),p.y+across.y*wide*cos(a)+flat.y*thick*sin(a),p.z+across.z*wide*cos(a)+flat.z*thick*sin(a),.86+.14*sin(a)]
    }))
  }
  for(let i=0;i<PAIRS-1;i++)for(const s of [1,-1]){
    // Out of one eyelet, over the tongue and in again a pair higher.
    const a=eyelet(i,s,side,.0004),b=eyelet(i+1,-s,side,.0004)
    const mid=a.p.clone().add(b.p).multiplyScalar(.5),rise=s>0?.0052:.0034
    strand([a.p.clone().addScaledVector(a.n,-.002),a.p.clone().addScaledVector(a.n,.0013),mid.add(V(0,rise,.001)),
      b.p.clone().addScaledVector(b.n,.0013),b.p.clone().addScaledVector(b.n,-.002)])
  }
  {
    const a=eyelet(0,1,side,.0004),b=eyelet(0,-1,side,.0004)
    strand([a.p.clone().addScaledVector(a.n,-.002),a.p.clone().addScaledVector(a.n,.0013),a.p.clone().add(b.p).multiplyScalar(.5).add(V(0,.004,0)),
      b.p.clone().addScaledVector(b.n,.0013),b.p.clone().addScaledVector(b.n,-.002)])
  }
  // The knot, two loops that fall to the sides and the two loose ends.
  const l=eyelet(PAIRS-1,1,side,.0004),r=eyelet(PAIRS-1,-1,side,.0004)
  const knot=l.p.clone().add(r.p).multiplyScalar(.5).add(V(0,.0085,.003))
  for(const [s,{p,n}] of [[1,l],[-1,r]]){
    strand([p.clone().addScaledVector(n,-.002),p.clone().addScaledVector(n,.0014),knot.clone().add(V(s*.004,-.0014,0))])
    // Long trousers cover the bow, and it would show through their hem.
    if(!bow)continue
    const at=(x,y,z)=>knot.clone().add(V(s*x,y,z))
    strand([at(.001,0,0),at(.012,.004,.005),at(.027,-.003,.012),at(.034,-.0135,.02),at(.029,-.0125,.0245),at(.018,-.0035,.0165),at(.007,.0015,.008),at(-.001,0,.002)])
    strand([at(0,-.0004,.001),at(.008,-.001,.012),at(.0165,-.0075,.0275),at(.0205,-.0165,.041)],.0022)
  }
  const ball=new T.SphereGeometry(1,10,8).scale(.0052,.0034,.0042).translate(knot.x,knot.y,knot.z)
  ball.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(3*ball.attributes.position.count).fill(1),3))
  parts.push(ball)
  return mergeGeometries(parts)
}
function eyelets(side){
  const parts=[]
  for(let i=0;i<PAIRS;i++)for(const s of [1,-1]){
    const {p,n}=eyelet(i,s,side,.0003)
    parts.push(new T.TorusGeometry(.0026,.0007,6,14).applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,0,1),n)).translate(p.x,p.y,p.z))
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
  const [shell,leather]=upper(side,caddie)
  mesh(bone,shell,leather).name='leather'
  mesh(bone,tongue(side),hide(new T.MeshStandardMaterial({color:caddie?0x343236:0x1d1c1b,roughness:.62,vertexColors:true,side:T.DoubleSide}),'shoe-tongue',{size:.06,depth:.4,finish:'outgoingLight-=totalSpecular*.5;'}))
  mesh(bone,laces(side,caddie),new T.MeshStandardMaterial({color:caddie?0xd8d7d2:0x2c2c2f,roughness:.94,vertexColors:true}))
  mesh(bone,eyelets(side),new T.MeshStandardMaterial({color:0x3a3a3c,roughness:.42,metalness:.8}))
  const sole=outsole(side),studs=cleats(side)
  const rubber=new T.MeshStandardMaterial({
    color:caddie?0xe2e1da:0x3b3a39,roughness:.86,vertexColors:true
  })
  mesh(bone,sole,surface(rubber,'golfer-sole',`
    float tread=abs(fract(39.*rest.z+16.*abs(rest.x)+.5)-.5);
    float base=smoothstep(.55,.68,cut.y);
    // A foam midsole on a harder outsole, with a fine groove between them.
    float parting=rest.y-(-.0585+.011*smoothstep(.17,.2,rest.z));
    diffuseColor.rgb*=mix(.72,1.12,smoothstep(-.0008,.0008,parting));
    diffuseColor.rgb*=1.-.45*exp(-parting*parting/.0000008)*(1.-smoothstep(.001,.004,grainSize()));
    vec4 scuff=bumps(rest*vec3(210.,330.,210.));
    diffuseColor.rgb*=1.+.22*scuff.x;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.062,.02),.4*smoothstep(-.056,-.072,rest.y+.006*scuff.x));
    diffuseColor.rgb*=1.-.35*base*(1.-smoothstep(.014,.115,tread));
    // The leaves around the sole keep the light from its foot.
    diffuseColor.rgb*=mix(.32,1.,smoothstep(-.076,-.046,rest.y));
  `)).name='sole'
  mesh(bone,studs,new T.MeshStandardMaterial({
    color:0xbcb9b3,roughness:.68,vertexColors:true
  })).name='cleats'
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
