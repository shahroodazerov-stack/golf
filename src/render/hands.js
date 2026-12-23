import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {mesh} from './common.js'
import {panel,surface,flesh} from './needlework.js'
import {material as scanned} from './materials.js'
import {fair} from './portrait.js'
import {chain,ellipsoid,handField,join,settle} from './handField.js'

const V=(...a)=>new T.Vector3(...a)
const {sin,cos,PI}=Math
const up=V(0,1,0)
const fade=(t,a,b)=>T.MathUtils.smoothstep(t,a,b)

// Average the normals where a tube closes on itself.
function close(geo,cols){
  const {normal}=geo.attributes,n=V(),m=V()
  for(let i=0;i<normal.count;i+=cols+1){
    n.fromBufferAttribute(normal,i).add(m.fromBufferAttribute(normal,i+cols)).normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
    normal.setXYZ(i+cols,n.x,n.y,n.z)
  }
  return geo
}

// These small patterns use millimetres. The palm is broad through the
// knuckles and rounded at the wrist. The centre of the grip stays hollow.
// Every part comes with its field, so that the skin can run over the joints.
// Rows and columns keep even angles, or the back of the hand, where the skin
// has the most to follow, would get the longest faces.
function pad(x,y,z,rx,ry,rz,cols=40,rows=28){
  const power=2/.79
  const geo=close(panel(cols,rows,(u,v)=>{
    const a=2*PI*u,rise=sin((v-.5)*PI)
    const width=Math.max(0,1-Math.abs(rise)**power)**(1/power)
    const reach=width/(Math.abs(sin(a))**power+Math.abs(cos(a))**power)**(1/power)
    return [.001*(x+rx*reach*sin(a)),.001*(y+ry*rise),.001*(z+rz*reach*cos(a)),1]
  }),cols)
  return {geo,field:ellipsoid(x,y,z,rx,ry,rz)}
}

// Sweep a taper around each joint chain. Use transported frames so the
// pads and flexion creases follow the bend around the handle.
function digit(knots,radius,side=0){
  const path=new T.CatmullRomCurve3(knots.map(p=>V(...p)))
  // The last rings close the fingertip in even steps of its curve.
  const count=22,sides=16
  const along=Array.from({length:count+1},(_,j)=>j<17?j/16*.86:.86+.14*sin((j-16)/6*PI/2))
  const points=along.map(t=>path.getPointAt(t))
  const middle=points.reduce((sum,p)=>sum.add(p),V()).multiplyScalar(1/points.length)
  // A common frame for all curl poses prevents a fingertip rotating
  // inside out while releasing the grip.
  const normals=[],binormals=[],pulps=[],radii=[]
  for(let j=0;j<=count;j++){
    const tangent=path.getTangentAt(along[j])
    const seed=normals.at(-1)??up
    const binormal=V().crossVectors(tangent,seed).normalize()
    normals.push(V().crossVectors(binormal,tangent))
    binormals.push(binormal)
    pulps.push(middle.clone().sub(points[j]).projectOnPlane(tangent).normalize())
    const v=along[j],tip=Math.max(0,(v-.86)/.14)
    // Its root lies inside the palm and must not push through the back.
    const root=.6+.4*fade(v,0,.17)
    radii.push(root*radius*(1.06-.27*v+.041*cos(6.1*PI*v-.47))*Math.sqrt(Math.max(0,1-tip*tip)))
  }
  const radial=V()
  const geo=close(panel(sides,count,(u,w)=>{
    const j=Math.round(w*count),v=along[j],a=u*2*PI
    const knuckle=cos(6.1*PI*v-.47)
    radial.copy(normals[j]).multiplyScalar(cos(a)).addScaledVector(binormals[j],sin(a))
    // Joints stand out along the back. The pulp fills out between them.
    const inside=radial.dot(pulps[j]),edge=fade(v,.12,.3)*(1-fade(v,.9,1))
    const r=radii[j]*(1+edge*(inside>0?-.035*inside*knuckle:-.05*inside*(knuckle-.2)))
    const p=radial.clone().multiplyScalar(r).add(points[j]).multiplyScalar(.001)
    const flex=1-.12*fade(knuckle,.58,1)*fade(v,.13,.3)
    return [p.x,p.y,p.z,flex]
  }),sides)
  const {uv}=geo.attributes
  for(let i=0;i<uv.count;i++)uv.setY(i,along[Math.floor(i/(sides+1))])
  return {geo:tile(geo,side>0?1:side<0?2:4),field:chain(points.map(p=>p.toArray()),radii,along)}
}

// Join the parts of one hand under a single skin.
function skinned({pads,fingers,thumb,bones=[]},clear=0){
  const field=handField({
    body:[...pads.map((part,i)=>({field:part.field,soft:i?13:0})),...bones],
    fingers:fingers.map(part=>part.field),thumb:thumb.field
  })
  const parts=[...pads,...fingers,thumb].map(part=>settle(part.geo,part.field,field,clear))
  return {shape:mergeGeometries(parts),field}
}

// The heads of the metacarpals and the tendons that run to them lift the
// skin on the back of the hand.
function backbone([x,y,z,rx,ry,rz],side){
  const bones=[],top=(a,b)=>x+rx*Math.max(0,1-Math.abs(a/ry)**2.53-Math.abs(b/rz)**2.53)**.395
  for(const at of [-28,-9.5,9.5,28]){
    const line=[-19,-8,4,15].map((b,i)=>{
      const a=at*[1,.86,.7,.52][i]
      return [top(a,b)-[9.7,5,4.7,4.8][i],(y+a)*side,(z+b)*side]
    })
    bones.push({field:chain(line,[10.2,4.4,3.9,3.2]),soft:4.5})
  }
  return bones
}

// Separate UV tiles for palm, lead and trail digits, cuff and the ball
// hold let one material cover the hand without an extra draw per finger.
function tile(geo,id){
  const {uv}=geo.attributes
  for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)+2*id)
  return geo
}

// The ball of the thumb in the same stages of the grip.
const thenar=[
  [21,5,15,17,29,18],[14,7,15,17,28,23],[1,11,16,16,25,29],[-8,14,16,16,24,32],
  [19,5,12,17,29,17],[19,5,23,17,29,18]
]

function metacarpals(stage){
  return [
    [24,-2,0,17,40,30],[20,-2,0,18,40,35],[10,-1,-2,18,39,43],[0,0,-3,19,39,51],
    [22.2,-2,0,18.7,40,30],[24,-2,0,17,40,30]
  ][stage]
}

// The fourth morph is different for each hand. Curl the glove
// tighter around the narrow steel. The bare thumb and fingertips
// open a channel for the shaft before the arm draws away.
function grip(side,stage=0){
  const release=stage>=4?0:stage
  const finger=p=>[p[0],p[1]*side,p[2]*side]
  const palm=metacarpals(stage)
  const thumb=thenar[stage]
  const pads=[palm,thumb].map(([x,y,z,...size],i)=>pad(...finger([x,y,z]),...size,...(i?[24,16]:[])))
  const fingers=[]
  for(let i=0;i<4;i++){
    const y=-29+i*19,length=[.81,.99,1.04,.96][i]
    const span=length*77
    // A partly released finger swings out from the knuckle before it
    // straightens. Preserve the length through the two middle poses.
    const path=[
      // The fingers close up towards their tips.
      [[22,y,-9],[15,y,-19],[1,y,-23],[-16,y*.97+1,-15],
        [-21,y*.93+2,-1],[-17,y*.89+3,11*length],[-10,y*.87+4,18*length]],
      [[20,y,-13],[13,y,-27],[-1,y,-34],[-18,y+1,-31],
        [-32,y+2,-21],[-36,y+3,-6],[-30,y+4,8*length]],
      [[12,y,-20],[10,y,-37],[-3,y*1.05,-52],[-23,y*1.09,-61],
        [-41,y*1.1,-58],[-54,y*1.11,-46],[-60,y*1.11,-36]],
      [[0,y,-24],[2,y*1.07,-42],[-2,y*1.17,-38-span*.51],
        [-12,y*1.23,-37-span*.78],[-27,y*1.25,-36-span]],
      [[22,y,-9],[10,y,-14],[-2,y,-14],[-12,y+1,-8],[-14,y+2,1],
        [-10,y+3,11*length],[0,y+4,16*length],[10*length,y+4,17*length]],
      [[22,y,-9],[13,y,-23],[2,y,-28],[-15,y,-33],[-24,y,-35],[-37,y,-38],[-46,y,-41]]
    ][stage]
    fingers.push(digit(path.map(finger),i?10.2-release*.18:9.1-release*.16,side))
  }
  const path=[
    [[27,-10,16],[21,4,25],[10,20,29],[-2,33,24],[-11,39,15]],
    [[21,-7,16],[12,11,26],[-1,28,27],[-13,38,19],[-21,43,5]],
    [[12,0,19],[3,21,19],[-12,39,12],[-25,45,-4],[-35,42,-21]],
    [[-4,20,21],[-17,39,-1],[-31,44,-27],[-39,34,-48]],
    [[26,-10,15],[19,0,24],[7,12,27],[-6,23,24],[-14,29,16],[-15,31,7]],
    [[27,-10,17],[20,8,33],[10,21,40],[-7,30,38],[-21,34,33]]
  ][stage]
  const tip=digit(path.map(finger),12.8-release*.25,side)
  const {shape,field}=skinned({pads,fingers,thumb:tip,bones:backbone(palm,side)},stage?14:13.3)
  if(!stage){
    // Compress the pads around the rubber. Keep the tighter steel
    // grip and open-hand morphs independent of the rubber diameter.
    const {position}=shape.attributes
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),z=position.getZ(i)
      const r=Math.hypot(x,z)
      if(r<.0133&&r>0)position.setXYZ(i,.0133*x/r,position.getY(i),.0133*z/r)
    }
  }
  return {shape,field}
}

// Several figures wear the same hands. Keep each grip once it is built.
const grips=new Map()
function held(side,stage=0){
  if(stage===4&&side<0)stage=5
  const key=side*10+side*stage
  if(!grips.has(key))grips.set(key,grip(side,stage))
  return grips.get(key)
}

// The bare left hand cradles the retrieved ball between thumb and middle
// finger, with the index finger extended towards the gallery.
function carryBall(){
  const palm=pad(2,-10,0,35,37,22)
  const [first,...rest]=[
    digit([[24,0,6],[32,27,8],[31,56,22],[19,73,41],[7,76,50]],10),
    digit([[10,2,6],[25,15,19],[24,24,43],[15,23,59],[-5,15,61]],10.5),
    digit([[-7,-4,4],[-6,8,29],[-10,10,49],[-18,-2,55],[-23,-13,50]],9.9),
    digit([[-24,-10,4],[-25,-1,20],[-26,-1,38],[-28,-13,45],[-27,-24,39]],8.5),
    digit([[-16,0,-5],[-33,10,2],[-39,25,13],[-34,43,26],[-22,48,37]],12.1)
  ]
  const thumb=rest.pop()
  const {shape}=skinned({pads:[palm],fingers:[first,...rest],thumb})
  // In the walking shot the ball rolls into the crook of the thumb.
  // Flatten the soft pads at both contact points on the same hand.
  const {position}=shape.attributes,p=V()
  for(const center of [V(0,.036,.026),V(-.032,.021,.041)]){
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).sub(center)
      if(p.lengthSq()>.0211**2)continue
      p.setLength(.0211).add(center)
      position.setXYZ(i,p.x,p.y,p.z)
    }
  }
  return shape
}

function morphs(geo,pattern){
  const stages=[1,2,3,4].map(pattern)
  for(const key of ['position','normal'])geo.morphAttributes[key]=stages.map(g=>g.attributes[key])
  return geo
}

const anchored=geo=>geo.setAttribute('anchor',geo.attributes.position).setAttribute('place',geo.attributes.position)

// How far above the joint of the hand the skin of the forearm ends.
export const CUFF=.046
// As many sides as the ring of points at the end of the forearm.
const rings=26,sides=20
// A figure without skin still has hands. Its wrists start from even points.
const even=Array.from({length:sides},(_,i)=>{
  const angle=2*PI*i/sides
  return {p:V(.0255*cos(angle),.0255*sin(angle),0),angle}
})

function wrist(glove){
  const geo=panel(sides,rings,(_,v)=>[0,v,0])
  // The first ring is the last one of the forearm.
  const profile=[25.55,25.55,25.55,25.5,25.3,24.8,24.3,23.8,23.4,23.5,24.1,25,26.4,25.4,22,17.8,13]
    .map((mm,i)=>.001*(mm+(glove&&i===8?3.2:glove&&(i===9||i===10)?2:0)))
  geo.userData.radius=Array.from({length:rings+1},(_,j)=>{
    const at=j/rings*(profile.length-1),i=Math.min(profile.length-2,Math.floor(at))
    return T.MathUtils.lerp(profile[i],profile[i+1],at-i)
  })
  for(const key of ['position','normal'])geo.attributes[key].setUsage(T.DynamicDrawUsage)
  // Pores keep to a cylinder at rest. The moving surface would slide under them.
  const {uv}=geo.attributes,rest=new Float32Array(uv.count*3)
  for(let i=0;i<uv.count;i++)rest.set([.025*sin(2*PI*uv.getX(i)),.025*cos(2*PI*uv.getX(i)),.11*uv.getY(i)],3*i)
  geo.setAttribute('anchor',new T.BufferAttribute(rest,3))
  // Veins, and what is sewn on the back of the glove, run on from the hand.
  geo.setAttribute('place',new T.BufferAttribute(new Float32Array(uv.count*3),3).setUsage(T.DynamicDrawUsage))
  return tile(geo,3)
}

// The wrist as a field of its own, in the frame of the palm. Every ring is an
// ellipse, and a point belongs to the nearest place along the centre line.
const near=new Float64Array(5),pulp=new Float64Array(5),tube=new Float64Array(5)
const sleeve=Array.from({length:rings+1},()=>({hub:V(),a:V(),b:V(),ra:0,rb:0}))
// The centre line once more as plain numbers: a corner, the way to the next
// and one over its squared length. The search below runs thousands of times
// a frame.
const line=new Float64Array(7*rings)
function straighten(){
  for(let i=0;i<rings;i++){
    const {x,y,z}=sleeve[i].hub,to=sleeve[i+1].hub,o=7*i
    const ex=to.x-x,ey=to.y-y,ez=to.z-z
    line[o]=x;line[o+1]=y;line[o+2]=z
    line[o+3]=ex;line[o+4]=ey;line[o+5]=ez
    line[o+6]=1/(ex*ex+ey*ey+ez*ez||1)
  }
}
function around(p,j){
  const px=p.x,py=p.y,pz=p.z
  let best=Infinity,at=0,part=0,x=0,y=0,z=0
  for(let i=j>7?j-7:0,end=j+7<rings?j+7:rings;i<end;i++){
    const o=7*i,ex=line[o+3],ey=line[o+4],ez=line[o+5]
    const dx=px-line[o],dy=py-line[o+1],dz=pz-line[o+2]
    let t=(dx*ex+dy*ey+dz*ez)*line[o+6]
    t=t<0?0:t>1?1:t
    const qx=dx-t*ex,qy=dy-t*ey,qz=dz-t*ez,d=qx*qx+qy*qy+qz*qz
    if(d<best){best=d;at=i;part=t;x=qx;y=qy;z=qz}
  }
  const {a:a0,b:b0,ra:r0,rb:s0}=sleeve[at],{a:a1,b:b1,ra:r1,rb:s1}=sleeve[at+1],w=1-part
  let ax=a0.x*w+a1.x*part,ay=a0.y*w+a1.y*part,az=a0.z*w+a1.z*part
  let bx=b0.x*w+b1.x*part,by=b0.y*w+b1.y*part,bz=b0.z*w+b1.z*part
  const ka=1/(Math.sqrt(ax*ax+ay*ay+az*az)||1),kb=1/(Math.sqrt(bx*bx+by*by+bz*bz)||1)
  ax*=ka;ay*=ka;az*=ka;bx*=kb;by*=kb;bz*=kb
  const ra=r0*w+r1*part,rb=s0*w+s1*part
  const u=(x*ax+y*ay+z*az)/ra,v=(x*bx+y*by+z*bz)/rb,l=Math.sqrt(u*u+v*v)||1
  const gu=u/l/ra,gv=v/l/rb,slope=1/(Math.sqrt(gu*gu+gv*gv)||1)
  tube[0]=(l-1)*slope
  tube[1]=(ax*gu+bx*gv)*slope
  tube[2]=(ay*gu+by*gv)*slope
  tube[3]=(az*gu+bz*gv)*slope
}

// The skin of the wrist spreads over the heel of the hand and sinks in once
// the two surfaces run parallel. What lies between them stays hidden.
const point=V(),rest=V(),outward=V()
function heel(surface,n,j,palm){
  const p=point.copy(surface).sub(palm.origin).applyQuaternion(palm.inverse).multiplyScalar(1000)
  palm.field(p.x,p.y,p.z,near)
  const soft=17
  if(near[0]>soft)return
  rest.copy(p)
  const out=outward.copy(n).applyQuaternion(palm.inverse)
  const facing=out.x*near[1]+out.y*near[2]+out.z*near[3]
  const {ra,rb}=sleeve[j],sunk=Math.max(0,-near[0])
  const push=(sunk+Math.max(0,25-(ra+rb)/2)*fade(sunk,0,6))*fade(facing,-.5,-.1)
  p.addScaledVector(out,push)
  const goal=.8-5.5*fade(sunk,3,14)
  function both(){
    palm.field(p.x,p.y,p.z,near)
    around(p,j)
    join(tube,near,soft)
  }
  both()
  for(let i=0;i<6;i++){
    const slope=tube[1]**2+tube[2]**2+tube[3]**2,miss=goal-tube[0]
    if(slope<.04||Math.abs(miss)<.02)break
    const step=T.MathUtils.clamp(miss/slope,-5,5)
    p.x+=step*tube[1];p.y+=step*tube[2];p.z+=step*tube[3]
    both()
  }
  const hidden=(1-fade(facing,-.75,-.25))*fade(sunk,2,7)
  p.lerp(rest,hidden)
  surface.copy(p).multiplyScalar(.001).applyQuaternion(palm.turn).add(palm.origin)
  p.set(tube[1],tube[2],tube[3]).applyQuaternion(palm.turn)
  n.lerp(p,(1-hidden)*(1-fade(near[0],soft*.45,soft))).normalize()
}

// A small cubic transition fills the bend from the two arm bones into
// the sculpted palm. Transport one frame down the centre line, so the
// wrist turns smoothly even as the elbow crosses the line of the club.
function bendWrist(part,start,arm,cuff,target,back,across,handle,hold,putter,palm){
  const shaft=across.clone(),delta=V()
  // Include the rig's vertical scale and the flatter, wider paddle.
  const butt=putter?-.148:-.146,gripRadius=putter?.0185:.017
  const taper=putter?.176:.155
  const {geometry}=part
  const {position,normal,place}=geometry.attributes
  const {radius}=geometry.userData
  const length=start.distanceTo(target)
  const a=start.clone().addScaledVector(arm,Math.min(.043,length*.46))
  const b=target.clone().addScaledVector(back,Math.min(.038,length*.36))
  // Ease extreme bends into the centre line to keep the cuff from
  // folding through itself at the top of the backswing.
  const middle=start.clone().lerp(target,.5)
  a.lerp(middle,.026)
  const angle=back.dot(start.clone().sub(target))/Math.max(length,.001)
  b.lerp(middle,.17+.21*(1-fade(angle,.55,.84)))
  const d1=a.clone().sub(start),d2=b.clone().sub(a),d3=target.clone().sub(b)
  const tangent=V(),axis=V(),surface=V(),n=V(),frames=[]
  for(let j=0;j<=rings;j++){
    const v=j/rings,s=1-v,center=V()
    center.copy(start).multiplyScalar(s**3).addScaledVector(a,3*s*s*v)
      .addScaledVector(b,3*v*v*s).addScaledVector(target,v**3)
    tangent.copy(d1).multiplyScalar(3*s*s).addScaledVector(d2,6*s*v).addScaledVector(d3,3*v*v)
    // Leave the forearm in a straight line and bend only past the joint of
    // the two skins. A low sun shows a few degrees there as a step.
    const straight=1-fade(v,.08,.34)
    if(straight){
      const pace=3*d1.length()
      center.lerp(axis.copy(start).addScaledVector(arm,pace*v),straight)
      tangent.lerp(axis.copy(arm).multiplyScalar(pace),straight)
    }
    const speed=Math.max(.004,tangent.length())
    tangent.normalize()
    axis.crossVectors(tangent,across)
    if(axis.lengthSq()<1.e-7)axis.crossVectors(tangent,Math.abs(tangent.x)<.9?V(1,0,0):up)
    axis.normalize()
    across.crossVectors(axis,tangent).normalize()
    // A wrist is half as wide again as it is thick, and so is the end of the
    // forearm. Only the joint of the two skins is round.
    const spread=fade(v,.03,.5)
    const width=1+.18*spread,depth=1-.33*spread
    // Where the forearm ends, its skin still narrows a little. Start with
    // that slope, so light runs across the joint without a step.
    const slope=T.MathUtils.lerp(-.02,(radius[Math.min(rings,j+1)]-radius[Math.max(0,j-1)])*rings/(2*speed),fade(v,.08,.4))
    frames.push({center,tangent:tangent.clone(),axis:axis.clone(),across:across.clone(),spread,width,depth,slope})
    const ring=sleeve[j]
    ring.hub.copy(center).sub(palm.origin).applyQuaternion(palm.inverse).multiplyScalar(1000)
    ring.a.copy(axis).applyQuaternion(palm.inverse)
    ring.b.copy(across).applyQuaternion(palm.inverse)
    ring.ra=radius[j]*depth*1000
    ring.rb=radius[j]*width*1000
  }
  straighten()
  // Start from the points of the forearm, wherever it has turned to, and even
  // out the steps between them on the way to the palm.
  const first=Math.atan2(cuff[0].dot(frames[0].axis),cuff[0].dot(frames[0].across))
  for(let j=0;j<=rings;j++){
    const {center,tangent,axis,across,spread,width,depth,slope}=frames[j],level=fade(j/rings,0,.4)
    for(let i=0;i<=sides;i++){
      const index=j*(sides+1)+i,a=first+cuff.turns[i]*(1-level)+2*PI*i/sides*level
      const x=sin(a),z=cos(a)
      const r=radius[j]+.00068*cos(a*3+.54)*spread
      surface.copy(center).addScaledVector(axis,depth*r*x).addScaledVector(across,width*r*z)
      n.copy(axis).multiplyScalar(x/depth).addScaledVector(across,z/width).addScaledVector(tangent,-slope).normalize()
      if(j>rings*.3)heel(surface,n,j,palm)
      // The inner side of a bent wrist can brush the butt cap. Let
      // the skin yield against the rubber while both hands are seated.
      if(hold){
        const h=delta.copy(surface).sub(handle).dot(shaft)
        delta.addScaledVector(shaft,-Math.max(butt,h))
        const limit=gripRadius-(gripRadius-.009)*fade(h,taper,taper+.012)
        const d=delta.lengthSq()
        if(d<limit*limit&&d>0)surface.addScaledVector(delta,hold*(limit/Math.sqrt(d)-1))
      }
      position.setXYZ(index,surface.x,surface.y,surface.z)
      normal.setXYZ(index,n.x,n.y,n.z)
      if(!place)continue
      surface.sub(palm.origin).applyQuaternion(palm.inverse)
      place.setXYZ(index,surface.x,surface.y,surface.z)
    }
  }
  position.needsUpdate=normal.needsUpdate=true
  if(place)place.needsUpdate=true
  part.frustumCulled=false
}

export function handMaterial(caddie=false,glove=false,skinMap=null){
  const material=new T.MeshStandardMaterial({
    color:glove?0xc1c6c9:0x89583f,
    map:glove?null:skinMap,
    roughness:glove?.68:.5,vertexColors:true,side:T.DoubleSide,
    // Throw shadows like the closed skin of the arm, or the two would
    // darken at different angles to the sun where they meet.
    shadowSide:T.BackSide
  })
  const tags=`
    // Parts start at even numbers and are one wide. Reach into the gap on
    // either side, or rounding turns single pixels of an edge into another part.
    float zone=floor(cut.x*.5+.25);
    vec2 handUV=cut-vec2(2.*zone,0.);
    float digit=step(.5,zone)*(1.-step(2.5,zone));
    float wrist=1.-step(.25,abs(zone-3.));
    float arm=0.;
    // Height of folds, seams and veins in metres, and where the back of a
    // digit is. The joints lie a third and two thirds down each one.
    float height=0.;
    float nailAxis=zone<1.5?.25:.75;
    float turned=abs(fract(handUV.x-nailAxis+.5)-.5);
    float dorsal=digit*(1.-smoothstep(.1,.24,turned));
    float fromJoint=80.*(cut.y-(cut.y<.516?.352:.68));
  `
  const palm=surface(material,glove?'golfer-glove':caddie?'caddie-palm':'golfer-palm',tags+(glove?`
    arm=wrist*(1.-smoothstep(.455,.478,cut.y));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.262,.106,.055),arm);
    float seam=1.-smoothstep(.005,.024,abs(cut.y-.5));
    diffuseColor.rgb*=1.-.39*seam*wrist;
    vec2 tile=handUV*vec2(21.,15.);
    vec2 vent=fract(tile+.5)-.5;
    float field=smoothstep(.27,.33,tile.y/15.)*(1.-smoothstep(.65,.71,tile.y/15.));
    float visible=1.-smoothstep(.35,.98,length(fwidth(tile)));
    diffuseColor.rgb*=1.-.44*(1.-smoothstep(.05,.18,length(vent)))*field*visible*digit;
    float worn=1.-arm;
    // Leather folds over the joints and creases where the hand closes.
    vec4 crumple=bumps(onHand*vec3(70.,170.,42.)+3.);
    float wander=1.4*crumple.x;
    float folds=crest(fromJoint+2.6+wander,.7)+crest(fromJoint+.2-wander,.9)+.8*crest(fromJoint-2.4+wander,.7);
    height-=.00042*folds*dorsal;
    diffuseColor.rgb*=1.-.13*folds*dorsal;
    // Slack leather gathers across the hand, in some places more than others.
    float slack=worn*(1.-digit)*smoothstep(-.12,.3,bumps(onHand*vec3(40.,34.,40.)+7.).x);
    float crease=pow(1.-min(1.,abs(crumple.x+.03)*2.6),2.);
    height-=(.0011*crease-.0012*crumple.x)*slack;
    diffuseColor.rgb*=1.-.07*crease*slack;
    // Fourchettes are sewn in along both sides of every finger.
    float side=80.*.11*(turned-.25);
    float reach=digit*smoothstep(.2,.3,cut.y),end=1.-smoothstep(.955,.985,cut.y);
    // The two seams meet over the tip, where the leather is gathered in.
    float sewn=reach*end*crest(side,.26);
    height-=.00045*sewn;
    height+=.0003*reach*end*(crest(side-.75,.5)+crest(side+.75,.5));
    float stitches=reach*end*crest(abs(side)-1.15,.2)*smoothstep(.15,.3,abs(fract(cut.y*52.)-.5))*(1.-smoothstep(.0003,.0011,grainSize()));
    height-=.0002*stitches;
    diffuseColor.rgb*=1.-.2*sewn-.12*stitches;
    float tuck=digit*smoothstep(.8,.9,cut.y);
    height+=.00006*tuck*sin(handUV.x*88.+9.*crumple.x)*(1.-smoothstep(.0004,.0016,grainSize()));
    // The inside of a bent finger folds as well, in fewer and deeper lines.
    float inner=digit*(1.-dorsal)*(crest(fromJoint+.9+2.*wander,.7)+.7*crest(fromJoint-1.5-2.*wander,.6)+.4*crest(fromJoint-5.+2.*wander,.5));
    height-=.0002*inner*(zone>1.5?.35:1.);
    diffuseColor.rgb*=1.-.05*inner;
    height+=.0006*digit*crumple.x;
    // The closure: a tab with a bound edge and one row of stitches, over a slit
    // that runs up into the cuff.
    vec2 spot=1000.*vec2(onHand.z-.001,onHand.y-.0335);
    float back=worn*(1.-digit)*step(.004,onHand.x);
    vec2 corner=abs(spot)-vec2(20.,15.5)+5.;
    float rim=length(max(corner,0.))+min(max(corner.x,corner.y),0.)-5.;
    float tab=back*(1.-smoothstep(-.35,.35,rim));
    height+=.0009*back*(1.-smoothstep(-.9,.5,rim));
    diffuseColor.rgb*=1.-.3*back*exp(-pow((rim-.7)/.75,2.));
    diffuseColor.rgb*=1.-.1*tab;
    float run=abs(corner.x)>abs(corner.y)?spot.y:spot.x;
    float dash=smoothstep(.18,.3,abs(fract(run/2.1)-.5));
    float thread=back*crest(rim+2.4,.34);
    height+=.00022*thread*(1.-dash)-.0002*thread*dash;
    diffuseColor.rgb*=1.-.3*thread*mix(.55,1.,dash);
    float slit=back*crest(spot.x+4.5,.5)*smoothstep(15.5,17.,spot.y);
    height-=.0007*slit;
    diffuseColor.rgb*=1.-.45*slit;
    // Elastic gathers the leather on the little finger's side of it.
    float gathers=back*smoothstep(16.5,18.5,spot.y)*(1.-smoothstep(27.,30.,spot.y))*smoothstep(-5.5,-8.,spot.x);
    height+=.00034*gathers*sin(2.7*spot.y+2.*crumple.x);
    diffuseColor.rgb*=1.-.1*gathers*(.5-.5*sin(2.7*spot.y+2.*crumple.x));
    // A glove that has been round the course is not one clean white.
    float grubby=smoothstep(-.12,.3,bumps(onHand*52.+11.).x);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.93,.915,.875),grubby*worn);
  `:`
    vec2 cell=floor(handUV*vec2(76.,120.));
    float grain=fract(52.9829189*fract(dot(cell,vec2(.06711,.00584))))-.5;
    // Blood shows in patches that ignore where one part ends.
    float warmth=.5+.8*bumps(onHand*48.).x;
    float closeup=1.-smoothstep(.04,.35,length(fwidth(cut)));
    diffuseColor.rgb*=1.+grain*.072*closeup+.069*warmth;
    float band=abs(fract(3.04*cut.y+.14+.026*sin(6.283*cut.x))-.5);
    float flex=(1.-smoothstep(.01,.05,band))*digit*smoothstep(.27,.36,cut.y)*(1.-dorsal);
    // Loose skin lies in fine folds across the back of a joint, darker and
    // redder than the skin on either side.
    float wander=1.1*bumps(rest*210.).x+.35*sin(30.*handUV.x);
    float major=cut.y<.516?1.:.62;
    float folds=(.55*crest(fromJoint+3.7+wander,.34)+crest(fromJoint+1.9-.6*wander,.42)+crest(fromJoint+.2+.8*wander,.5)+
      .9*crest(fromJoint-1.6-wander,.4)+.5*crest(fromJoint-3.2+wander,.34))*dorsal*major;
    float joint=exp(-fromJoint*fromJoint/30.)*dorsal*major;
    height-=.00025*folds;
    diffuseColor.rgb*=mix(vec3(1.),vec3(.93,.8,.76),.75*joint)*(1.-.17*folds*closeup);
    // Veins show faintly under the back of a closed hand and sink before the
    // wrist. Where the skin is slack they do not show at all.
    if(digit<.5){
      vec3 h=1000.*onHand+3.*bumps(onHand*60.+5.).xyz;
      float open=smoothstep(10.,20.,h.x)*(1.-wrist);
      float veins=exp(-pow((h.y-9.-.28*h.z-2.4*sin(.11*h.z+1.))/2.1,2.))+.8*exp(-pow((h.y+7.+.33*h.z+2.*sin(.13*h.z))/1.9,2.));
      height+=.00026*veins*open;
      diffuseColor.rgb*=1.-vec3(.05,.015,.0)*veins*open;
    }
    float nail=length((handUV-vec2(nailAxis,.824))/vec2(.103,.076));
    float plate=1.-smoothstep(.82,1.,nail);
    float rim=1.-smoothstep(.01,.135,abs(nail-1.));
    diffuseColor.rgb*=1.-.18*flex*closeup-.12*rim*digit*closeup;
    diffuseColor.rgb+=vec3(.055,.04,.031)*plate*digit*closeup;
    height+=(.0003*plate-.00025*rim)*digit;
    arm=wrist*(1.-smoothstep(.19,.67,cut.y));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.262,.106,.055)*(1.+grain*.06),arm);
    ${caddie?`diffuseColor.rgb*=vec3(${fair.map(v=>v.toFixed(3))});`:''}
  `),glove?`
    float soft=arm,thin=0.;
    outgoingLight-=totalSpecular*.2*arm;
  `+flesh:`
    float soft=1.,thin=.25*digit*smoothstep(.35,.75,cut.y);
    outgoingLight-=totalSpecular*.2;
  `+flesh,(glove?'uniform sampler2D leather;\n':'')+`varying vec3 onHand;
  // A narrow crest or groove, spread over a pixel once it is finer than one.
  float crest(float d,float w){float wide=max(w,.75*fwidth(d)),x=d/wide;return exp(-x*x)*w/wide;}
`,glove?`
    // Tilt the light across the slopes of what was drawn above.
    {
      float seen=1.-smoothstep(.0004,.0022,grainSize());
      if(seen>0.){
        vec3 ds=dFdx(-vViewPosition),dt=dFdy(-vViewPosition),rs=cross(dt,normal),rt=cross(normal,ds);
        float det=dot(ds,rs);
        vec3 tilt=sign(det)*(dFdx(height)*rs+dFdy(height)*rt)*seen;
        if(abs(det)>1.e-12)normal=normalize(abs(det)*normal-tilt);
      }
    }
    float near=(1.-smoothstep(.0011,.005,grainSize()))*(1.-arm);
    vec4 pores=swatch(leather,.075,lay);
    normal=bend(normal,faceDirection*pores.xyz*.42*near);
    diffuseColor.rgb*=1.+.22*pores.w*near;
    // Bare skin shows above the cuff.
    float fine=arm*(1.-smoothstep(.0005,.003,grainSize()));
    if(fine>0.){
      vec4 skin=bumps(rest*1150.),lines=bumps(rest*vec3(340.,520.,340.));
      normal=bend(normal,faceDirection*(skin.yzw*.095+lines.yzw*.06)*fine);
      roughnessFactor+=.07*skin.x*fine;
    }
    roughnessFactor=mix(roughnessFactor,.5,arm);
  `:`
    // Tilt the light across the slopes of what was drawn above.
    {
      float seen=1.-smoothstep(.0004,.0022,grainSize());
      if(seen>0.){
        vec3 ds=dFdx(-vViewPosition),dt=dFdy(-vViewPosition),rs=cross(dt,normal),rt=cross(normal,ds);
        float det=dot(ds,rs);
        vec3 tilt=sign(det)*(dFdx(height)*rs+dFdy(height)*rt)*seen;
        if(abs(det)>1.e-12)normal=normalize(abs(det)*normal-tilt);
      }
    }
    float fine=1.-smoothstep(.0005,.003,grainSize());
    vec4 pores=bumps(rest*1150.),lines=bumps(rest*vec3(340.,520.,340.));
    normal=bend(normal,faceDirection*(pores.yzw*.095+lines.yzw*.06)*fine);
    roughnessFactor+=.07*pores.x*fine;
    roughnessFactor=mix(roughnessFactor,.34,plate*digit*closeup);
  `)
  // Detail is anchored to the hand at rest, not to the moving wrist.
  const place=palm.onBeforeCompile
  palm.onBeforeCompile=shader=>{
    place(shader)
    shader.vertexShader='attribute vec3 anchor;\n'+'attribute vec3 place;\nvarying vec3 onHand;\n'+shader.vertexShader.replace('rest=position; cut=uv; lay=normal;','onHand=place;rest=anchor; cut=uv; lay=uv.x>5.5&&uv.x<7.5?vec3(normalize(anchor.xy),0.):normal;')
  }
  if(glove){
    const compile=palm.onBeforeCompile,grain=scanned('leather')
    palm.onBeforeCompile=shader=>{
      compile(shader)
      shader.uniforms.leather=grain
    }
  }
  if(material.map){
    // Wrap a patch from the arm's original atlas around the hand and wrist.
    const compile=palm.onBeforeCompile
    palm.onBeforeCompile=shader=>{
      compile(shader)
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        // The patch follows the place on the hand, so that parts that share a
        // surface also share its tint.
        vec2 shift=vec2(17.*sin(71.*onHand.x+40.*onHand.z),17.5+17.5*sin(53.*onHand.y+31.*onHand.z));
        vec2 skinPatch=(vec2(723.,835.)+shift)/1024.;
        diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(map,skinPatch).rgb,.55);
      `)
    }
  }
  return palm
}

// None of the grip pieces change the arm target, hand bone or club axis.
// The glove is worn on the lead hand until the putter comes out.
export class Hand {
  constructor(root,bone,side,caddie,skin,glove,cuff=even){
    this.cuff=cuff.map(({p})=>p)
    this.ring=this.cuff.map(p=>p.clone())
    this.ring.turns=[...cuff.map(({angle})=>angle-cuff[0].angle),2*PI]
    this.left=side===1
    this.bone=bone
    this.closed=new T.Group()
    bone.add(this.closed)
    const wrapped=anchored(held(side).shape.clone())
    if(!caddie)morphs(wrapped,i=>held(side,i).shape)
    this.palm=mesh(this.closed,wrapped,skin)
    this.wrist=new T.Group()
    root.add(this.wrist)
    this.bareWrist=mesh(this.wrist,wrist(false),skin)
    if(caddie)return
    if(side===1){
      this.glove=mesh(this.closed,wrapped,glove)
      this.band=mesh(this.wrist,wrist(true),glove)
      this.carry=mesh(bone,anchored(carryBall()),skin)
    }
  }

  // Seat the closed hands on the physical shaft before solving the
  // elbows. A slide or one-handed carry retains its own palm targets.
  seat(wrist,handle,axis,index,pose,shoulder){
    this.hold=0
    if(pose.origin&&!pose.afoot||!pose.grasp)return
    const putter=index===13
    const offset=this.bone.position.clone().sub(handle).dot(axis)
    const distance=(this.left?-1:1)*.038
    this.hold=pose.grasp*(1-fade(Math.abs(offset-distance),.018,.034))
    if(!this.hold||putter)return
    this.fixed=index<2?(this.left?.68:2.38):(this.left?-2.46:-.46)
    const back=V(cos(this.fixed),0,-sin(this.fixed)).applyQuaternion(this.bone.quaternion)
    const palm=handle.clone().addScaledVector(axis,distance)
    // Keep the wrist behind the knuckles. As the shaft comes into
    // line with the forearm, leave room for its end beside the wrist.
    const fore=shoulder.clone().sub(palm)
    const length=fore.length()
    fore.normalize()
    const cosine=fore.dot(back)
    const along=fore.clone().addScaledVector(back,-cosine)
    const spread=fade(Math.abs(fore.dot(axis)),.54,.91)
    const pressure=fade(-fore.dot(axis),.61,.88)*(1-fade(cosine,.21,.65))
    const reach=.097+.018*fade(length,.594,.68)+.016*pressure
    const base=(this.left?.049:.056)+.012*spread+(this.left?.019:.04)*pressure
    const depth=Math.max(base,cosine*reach)
    const slope=Math.sqrt(Math.max(0,reach*reach-depth*depth))
    const wanted=palm.addScaledVector(back,depth).addScaledVector(along.normalize(),slope)
    wrist.lerp(wanted,this.hold)
    const excess=shoulder.distanceTo(wrist)-.589
    if(excess>0)wrist.lerp(shoulder,.58*excess/(.589+excess)*this.hold)
  }

  fit(elbow,end,turned,handle,index,pose){
    const putter=index===13
    const {position:palm,quaternion}=this.bone
    const bare=putter||!this.glove
    if(this.glove){
      this.glove.visible=this.band.visible=!bare
      this.palm.visible=this.bareWrist.visible=bare
      this.carry.visible=!!(pose.retrieved&&pose.ballHand==='handL')
    }
    this.closed.visible=!this.carry?.visible
    const flex=this.palm.morphTargetInfluences
    // Wedge poses provide a continuous release as well as a boolean
    // relaxed flag. Use the former to avoid popping open mid-swing.
    const release=pose.relaxed!==undefined&&pose.release?pose.release:pose.relaxed?1:0
    const amount=this.left?pose.leftRelaxAmount??0:pose.relaxAmount??release
    const open=flex?T.MathUtils.clamp(amount,0,1):0
    // Move the palm around the existing shaft. Hands that have let go of
    // the club keep the location authored by the pose.
    const inverse=quaternion.clone().invert()
    const socket=handle.clone().sub(palm).applyQuaternion(inverse)
    if(flex){
      for(let i=0;i<3;i++)flex[i]=Math.max(0,1-Math.abs(3*open-i-1))
      if(!this.left){
        const slide=pose.uncurl??0
        flex[3]=slide
        for(let i=0;i<3;i++)flex[i]*=1-slide
      }
      if(this.glove){
        // The lead hand slides past the rubber grip during the carry.
        // Blend back into the release pattern when the fingers open.
        const steel=fade(-socket.y,.128,.197)*(1-fade(Math.hypot(socket.x,socket.z),.014,.042))
        flex[3]=steel*Math.max(0,1-3*open)
        for(let i=0;i<4;i++){
          this.glove.morphTargetInfluences[i]=flex[i]
        }
      }
    }
    const hold=this.hold
    const offset=socket.y-(this.left?.038:-.038)
    socket.y=0
    socket.multiplyScalar(1-fade(socket.length(),.018,.045))
    socket.y=offset*hold
    this.closed.position.copy(socket).multiplyScalar(1-open)
    const forearm=end.clone().sub(palm).applyQuaternion(inverse).sub(socket)
    // The trailing hand rolls past the back of the shaft during release.
    // Unwrap that turn so opening the hand never reverses it at 180°.
    const roll=this.left?0:fade(open,.05,.95)
    let yaw=Math.atan2(-forearm.z,forearm.x)
    if(yaw<0&&pose.release&&pose.relaxed!==undefined)yaw+=2*PI
    if(pose.gripLock&&(!pose.palm||pose.carryByShaft===0)){
      // Both hands turn with the grip. The projected wrist vector can
      // vanish when the forearm passes almost parallel to the shaft.
      yaw=this.left?-2.46:-.46
    }
    if(hold&&!putter&&!pose.gripLock){
      const fixed=this.fixed
      yaw=fixed+(1-hold)*Math.atan2(sin(yaw-fixed),cos(yaw-fixed))
    }
    const twist=this.left?pose.leftGripRoll??0:0
    this.closed.rotation.set(0,yaw*(1-roll)+twist,roll*.5*PI,'YXZ')
    // Roll the heel of the palm away from the shaft as the fingers
    // uncurl. In a loose grip the putter slides through this opening.
    if(!this.left&&pose.uncurl){
      const lift=V(.006,0,.015).applyQuaternion(this.closed.quaternion)
      this.closed.position.addScaledVector(lift,pose.uncurl)
    }
    if(this.left&&open)this.closed.position.add(V(.031*open,0,0).applyQuaternion(this.closed.quaternion))
    const arm=end.clone().sub(elbow).normalize()
    const start=end.clone().addScaledVector(arm,-CUFF)
    this.cuff.forEach((p,i)=>this.ring[i].copy(p).applyQuaternion(turned))
    const target=palm.clone()
    const q=quaternion.clone().multiply(this.closed.quaternion)
    // The forearm meets a closed fist on the back of its heel, at a slant.
    const origin=this.closed.position.clone().applyQuaternion(quaternion).add(palm)
    const lean=start.clone().sub(origin).applyQuaternion(q.clone().invert()).normalize()
    const back=V(1,0,0).lerp(lean,.5).multiplyScalar(1-open).add(V(0,0,this.left?open:-open)).normalize().applyQuaternion(q)
    if(twist)back.applyAxisAngle(up.clone().applyQuaternion(quaternion),-twist)
    const across=up.clone().applyQuaternion(q)
    if(this.closed.visible){
      target.add(V((.018+.009*hold)*(1-open),0,0).applyQuaternion(q))
      target.add(this.closed.position.clone().applyQuaternion(quaternion))
    }else back.copy(start).sub(target).normalize()
    const turn=this.closed.visible?q:quaternion
    const shape=[2,-10,0,35,37,22]
    if(this.closed.visible){
      const weights=flex?[0,0,0,0].map((_,i)=>flex[i]):[0,0,0,0],side=this.left?1:-1
      const base=1-weights.reduce((sum,w)=>sum+w,0)
      const last=this.left?4:5
      metacarpals(0).forEach((value,i)=>{
        shape[i]=value*base
        weights.forEach((w,k)=>{shape[i]+=w*metacarpals(k===3?last:k+1)[i]})
        if(i===1||i===2)shape[i]*=side
      })
    }
    // Lay the wrist over the ball of the thumb as well as the palm.
    const palmField=ellipsoid(...shape),ball=[0,0,0,0,0,0]
    let field=palmField
    if(this.closed.visible){
      const weights=flex??[0,0,0,0],side=this.left?1:-1
      let base=1
      for(let k=0;k<4;k++)base-=weights[k]
      const last=this.left?4:5
      for(let i=0;i<6;i++){
        ball[i]=thenar[0][i]*base
        for(let k=0;k<4;k++)ball[i]+=weights[k]*thenar[k===3?last:k+1][i]
        if(i===1||i===2)ball[i]*=side
      }
      const mound=ellipsoid(...ball)
      field=(x,y,z,out)=>{
        palmField(x,y,z,out)
        mound(x,y,z,pulp)
        join(out,pulp,13)
      }
    }
    const heelOf={origin:this.closed.visible?origin:palm,turn,inverse:turn.clone().invert(),field}
    bendWrist(bare?this.bareWrist:this.band,start,arm,this.ring,target,back,across,handle,hold*(1-open),putter,heelOf)
  }
}
