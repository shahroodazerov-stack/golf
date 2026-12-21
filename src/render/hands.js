import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {mesh} from './common.js'
import {panel,surface,thread} from './needlework.js'

const V=(...a)=>new T.Vector3(...a)
const {sin,cos,PI}=Math
const up=V(0,1,0)
const fade=(t,a,b)=>T.MathUtils.smoothstep(t,a,b)
const curve=x=>Math.sign(x)*Math.abs(x)**.79

// These small patterns use millimetres. The palm is broad through the
// knuckles and rounded at the wrist. The centre of the grip stays hollow.
function pad(x,y,z,rx,ry,rz){
  return panel(22,14,(u,v)=>{
    const a=2*PI*u,b=(v-.5)*PI
    const width=curve(cos(b))
    const depth=curve(cos(a))
    const tone=.93+.07*width
    return [.001*(x+rx*width*curve(sin(a))),.001*(y+ry*curve(sin(b))),
      .001*(z+rz*width*depth),tone]
  })
}

// Sweep a taper around each joint chain. Use transported frames so the
// pads and flexion creases follow the bend around the handle.
function digit(knots,radius,side=0){
  const path=new T.CatmullRomCurve3(knots.map(p=>V(...p)))
  const count=22,points=path.getSpacedPoints(count)
  // A common frame for all curl poses prevents a fingertip rotating
  // inside out while releasing the grip.
  const normals=[],binormals=[]
  for(let j=0;j<=count;j++){
    const tangent=path.getTangentAt(j/count)
    const seed=normals.at(-1)??up
    const binormal=V().crossVectors(tangent,seed).normalize()
    normals.push(V().crossVectors(binormal,tangent))
    binormals.push(binormal)
  }
  const geo=panel(12,count,(u,v)=>{
    const i=Math.round(v*count),a=u*2*PI
    const knuckle=cos(6.1*PI*v-.47)
    const tip=Math.max(0,(v-.86)/.14)
    const r=radius*(1.06-.27*v+.041*knuckle)*Math.sqrt(Math.max(0,1-tip*tip))
    const p=points[i].clone().addScaledVector(normals[i],r*cos(a))
      .addScaledVector(binormals[i],r*sin(a)).multiplyScalar(.001)
    const flex=1-.12*fade(knuckle,.58,1)*fade(v,.13,.3)
    return [p.x,p.y,p.z,flex*(.86+.14*fade(v,.02,.21))]
  })
  return tile(geo,side>0?1:side<0?2:4)
}

// Separate UV tiles for palm, lead and trail digits, cuff and the ball
// hold let one material cover the hand without an extra draw per finger.
function tile(geo,id){
  const {uv}=geo.attributes
  for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)+2*id)
  return geo
}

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
  if(stage===4&&side<0)stage=5
  const release=stage>=4?0:stage
  const finger=p=>[p[0],p[1]*side,p[2]*side]
  const palm=metacarpals(stage)
  const thumb=[
    [21,5,15,17,29,18],[14,7,15,17,28,23],[1,11,16,16,25,29],[-8,14,16,16,24,32],
    [19,5,12,17,29,17],[19,5,23,17,29,18]
  ][stage]
  const parts=[palm,thumb].map(([x,y,z,...size])=>pad(...finger([x,y,z]),...size))
  for(let i=0;i<4;i++){
    const y=-29+i*19,length=[.81,.99,1.04,.96][i]
    const span=length*77
    // A partly released finger swings out from the knuckle before it
    // straightens. Preserve the length through the two middle poses.
    const path=[
      [[22,y,-9],[15,y,-19],[1,y,-23],[-16,y+1,-15],
        [-21,y+2,-1],[-17,y+3,11*length],[-10,y+4,18*length]],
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
    parts.push(digit(path.map(finger),i?10.2-release*.18:9.1-release*.16,side))
  }
  const path=[
    [[27,-10,16],[21,4,25],[10,20,29],[-2,33,24],[-11,39,15]],
    [[21,-7,16],[12,11,26],[-1,28,27],[-13,38,19],[-21,43,5]],
    [[12,0,19],[3,21,19],[-12,39,12],[-25,45,-4],[-35,42,-21]],
    [[-4,20,21],[-17,39,-1],[-31,44,-27],[-39,34,-48]],
    [[26,-10,15],[19,0,24],[7,12,27],[-6,23,24],[-14,29,16],[-15,31,7]],
    [[27,-10,17],[20,8,33],[10,21,40],[-7,30,38],[-21,34,33]]
  ][stage]
  parts.push(digit(path.map(finger),12.8-release*.25,side))
  return mergeGeometries(parts)
}

// The bare left hand cradles the retrieved ball between thumb and middle
// finger, with the index finger extended towards the gallery.
function carryBall(){
  const shape=mergeGeometries([
    pad(2,-10,0,35,37,22),
    digit([[24,0,6],[32,27,8],[31,56,22],[19,73,41],[7,76,50]],10),
    digit([[10,2,6],[25,15,19],[24,24,43],[15,23,59],[-5,15,61]],10.5),
    digit([[-7,-4,4],[-6,8,29],[-10,10,49],[-18,-2,55],[-23,-13,50]],9.9),
    digit([[-24,-10,4],[-25,-1,20],[-26,-1,38],[-28,-13,45],[-27,-24,39]],8.5),
    digit([[-16,0,-5],[-33,10,2],[-39,25,13],[-34,43,26],[-22,48,37]],12.1)
  ])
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
  shape.computeVertexNormals()
  return shape
}

// Place the closure on the back of the glove. Use the reciprocal power
// of the palm cross-section so all four corners follow the leather.
function closure(stage=0){
  const [px,py,pz,rx,ry,rz]=metacarpals(stage)
  const power=2/.79
  return panel(20,16,(u,v)=>{
    const y=(v-.5)*46,z=(u-.5)*(42-3*(2*v-1)**4)
    const r=1-Math.abs(y/ry)**power-Math.abs(z/rz)**power
    const hem=Math.min(u,1-u,v,1-v)
    const rise=fade(hem,0,.099)
    const x=px+rx*r**(1/power)+.25+.83*rise
    return [x*.001,(py+y)*.001,(pz+z)*.001,.62+.38*rise]
  },true)
}

function morphs(geo,pattern){
  const stages=[1,2,3,4].map(pattern)
  for(const key of ['position','normal'])geo.morphAttributes[key]=stages.map(g=>g.attributes[key])
  return geo
}

const rings=16,sides=16
const circle=Array.from({length:sides+1},(_,i)=>{
  const a=i/sides*PI*2
  return [sin(a),cos(a),cos(a*3+.54)]
})

function wrist(glove){
  const geo=panel(sides,rings,(_,v)=>{
    const seam=glove?1-.27*(Math.abs(v-.38)<.024)-.08*(v<.38):1
    return [0,v,0,seam]
  })
  const radius=[]
  for(let i=0;i<=rings;i++){
    const v=i/rings
    const r=.024+.004*fade(v,.47,.85)-.009*(1-fade(v,0,.21))-.016*fade(v,.81,1)
    const cuff=glove?.005*fade(v,.15,.29)*(1-fade(v,.37,.52)):0
    radius.push(r+cuff)
  }
  geo.userData.radius=radius
  for(const key of ['position','normal'])geo.attributes[key].setUsage(T.DynamicDrawUsage)
  return tile(geo,3)
}

// A small cubic transition fills the bend from the two arm bones into
// the sculpted palm. Transport one frame down the centre line, so the
// wrist turns smoothly even as the elbow crosses the line of the club.
function bendWrist(part,start,arm,target,back,across){
  const {geometry}=part
  const {position,normal}=geometry.attributes
  const {radius}=geometry.userData
  const length=start.distanceTo(target)
  const a=start.clone().addScaledVector(arm,Math.min(.043,length*.46))
  const b=target.clone().addScaledVector(back,Math.min(.029,length*.29))
  // Ease extreme bends into the centre line to keep the cuff from
  // folding through itself at the top of the backswing.
  const middle=start.clone().lerp(target,.5)
  a.lerp(middle,.12)
  const angle=back.dot(start.clone().sub(target))/Math.max(length,.001)
  b.lerp(middle,.17+.21*(1-fade(angle,.55,.84)))
  const d1=a.clone().sub(start),d2=b.clone().sub(a),d3=target.clone().sub(b)
  const center=V(),tangent=V(),axis=V(),surface=V(),n=V()
  for(let j=0;j<=rings;j++){
    const v=j/rings,s=1-v
    center.copy(start).multiplyScalar(s**3).addScaledVector(a,3*s*s*v)
      .addScaledVector(b,3*v*v*s).addScaledVector(target,v**3)
    tangent.copy(d1).multiplyScalar(3*s*s).addScaledVector(d2,6*s*v).addScaledVector(d3,3*v*v)
    const speed=Math.max(.004,tangent.length())
    tangent.normalize()
    axis.crossVectors(tangent,across)
    if(axis.lengthSq()<1.e-7)axis.crossVectors(tangent,Math.abs(tangent.x)<.9?V(1,0,0):up)
    axis.normalize()
    across.crossVectors(axis,tangent).normalize()
    const spread=fade(v,.44,.88)
    const width=1+.21*spread,depth=.89-.18*spread
    const slope=(radius[Math.min(rings,j+1)]-radius[Math.max(0,j-1)])*rings/(2*speed)
    for(let i=0;i<=sides;i++){
      const [x,z,ripple]=circle[i],index=j*(sides+1)+i
      const r=radius[j]+.00068*ripple
      surface.copy(center).addScaledVector(axis,depth*r*x).addScaledVector(across,width*r*z)
      position.setXYZ(index,surface.x,surface.y,surface.z)
      n.copy(axis).multiplyScalar(x/depth).addScaledVector(across,z/width).addScaledVector(tangent,-slope).normalize()
      normal.setXYZ(index,n.x,n.y,n.z)
    }
  }
  position.needsUpdate=normal.needsUpdate=true
  part.frustumCulled=false
}

export function handMaterial(caddie=false,glove=false,skinMap=null){
  const material=new T.MeshStandardMaterial({
    color:glove?0xc1c6c9:caddie?0x9e8879:0x855037,
    map:caddie||glove?null:skinMap,
    roughness:glove?.76:.64,vertexColors:true,side:T.DoubleSide
  })
  const tags=`
    float zone=floor(cut.x*.5);
    vec2 handUV=cut-vec2(2.*zone,0.);
    float digit=step(.5,zone)*(1.-step(2.5,zone));
  `
  const palm=surface(material,glove?'golfer-glove':'golfer-palm',tags+(glove?`
    vec2 tile=handUV*vec2(21.,15.);
    vec2 vent=fract(tile+.5)-.5;
    float field=smoothstep(.13,.2,tile.y/15.)*(1.-smoothstep(.65,.71,tile.y/15.));
    float visible=1.-smoothstep(.35,.98,length(fwidth(tile)));
    diffuseColor.rgb*=1.-.44*(1.-smoothstep(.05,.18,length(vent)))*field*visible*digit;
  `:`
    vec2 cell=floor(handUV*vec2(76.,120.));
    float grain=fract(52.9829189*fract(dot(cell,vec2(.06711,.00584))))-.5;
    float warmth=.5+.5*sin(21.*cut.y+1.5*sin(cut.x*12.56));
    float closeup=1.-smoothstep(.04,.35,length(fwidth(cut)));
    diffuseColor.rgb*=1.+grain*.072*closeup+.069*warmth;
    float band=abs(fract(3.04*cut.y+.14+.026*sin(6.283*cut.x))-.5);
    float flex=(1.-smoothstep(.01,.05,band))*digit*step(.19,cut.y);
    float nailAxis=zone<1.5?.25:.75;
    float nail=length((handUV-vec2(nailAxis,.824))/vec2(.103,.076));
    float plate=1.-smoothstep(.82,1.,nail);
    float rim=1.-smoothstep(.01,.135,abs(nail-1.));
    diffuseColor.rgb*=1.-.18*flex*closeup-.12*rim*digit*closeup;
    diffuseColor.rgb+=vec3(.055,.04,.031)*plate*digit*closeup;
  `))
  if(material.map){
    // Wrap a patch from the arm's original atlas around the wrist. The
    // cyclic coordinate brings the two sides of the seam back together.
    const compile=palm.onBeforeCompile
    palm.onBeforeCompile=shader=>{
      compile(shader)
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 skinPatch=vec2(723.+17.*cos(6.283185*cut.x),835.+35.*cut.y)/1024.;
        diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(map,skinPatch).rgb,.55);
      `)
    }
  }
  return palm
}

// None of the grip pieces change the arm target, hand bone or club axis.
// The glove is worn on the lead hand until the putter comes out.
export class Hand {
  constructor(root,bone,side,caddie,skin,glove){
    this.left=side===1
    this.bone=bone
    this.closed=new T.Group()
    bone.add(this.closed)
    const wrapped=grip(side)
    if(!caddie)morphs(wrapped,i=>grip(side,i))
    this.palm=mesh(this.closed,wrapped,skin)
    this.wrist=new T.Group()
    root.add(this.wrist)
    this.bareWrist=mesh(this.wrist,wrist(false),skin)
    if(caddie)return
    if(side===1){
      this.glove=mesh(this.closed,wrapped,glove)
      const leather=surface(new T.MeshStandardMaterial({
        color:0xc9cdd0,vertexColors:true,roughness:.8
      }),'golfer-strap',`
        vec2 badge=(cut-.5)/vec2(.307,.112);
        float stamp=abs(badge.x)<1.?embroidery(badge):0.;
        diffuseColor.rgb*=1.-.88*stamp;
      `,'',thread)
      this.flap=mesh(this.glove,morphs(closure(),closure),leather)
      this.band=mesh(this.wrist,wrist(true),glove)
      this.carry=mesh(bone,carryBall(),skin)
    }
  }

  fit(elbow,end,handle,putter,pose){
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
          this.glove.morphTargetInfluences[i]=this.flap.morphTargetInfluences[i]=flex[i]
        }
      }
    }
    socket.y=0
    socket.multiplyScalar(1-fade(socket.length(),.018,.045))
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
      yaw=this.left?-1.98:-.88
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
    const start=end.clone().addScaledVector(arm,-.042)
    const target=palm.clone()
    const q=quaternion.clone().multiply(this.closed.quaternion)
    const back=V(1-open,0,this.left?open:-open).normalize().applyQuaternion(q)
    if(twist)back.applyAxisAngle(up.clone().applyQuaternion(quaternion),-twist)
    const across=up.clone().applyQuaternion(q)
    if(this.closed.visible){
      target.add(V(.018*(1-open),0,0).applyQuaternion(q))
      target.add(this.closed.position.clone().applyQuaternion(quaternion))
    }else back.copy(start).sub(target).normalize()
    bendWrist(bare?this.bareWrist:this.band,start,arm,target,back,across)
  }
}
