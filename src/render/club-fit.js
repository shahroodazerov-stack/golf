import * as T from 'three'
import {mesh} from './common.js'
import {panel,surface} from './needlework.js'

const V=(...a)=>new T.Vector3(...a)
const up=V(0,1,0)
const {sin,cos,PI}=Math

// The swing keys describe the ray through the hands and the middle of
// the ball. The steel or graphite actually enters the head at the heel.
// Build in metres at impact, then rotate about the centre of the grip.
// Keep the actor's vertical compression out of the equipment entirely.
function frame(pose,scale){
  const axis=pose.shaft.clone().multiply(scale).normalize()
  const q=pose.clubQ
  if(q){
    const across=V(1,0,0).applyQuaternion(q).multiply(scale).projectOnPlane(axis).normalize()
    const back=V().crossVectors(across,axis)
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(across,axis,back))
  }
  const {x,y,z}=axis
  const swing=Math.atan2(x,-y),bank=Math.atan2(z,Math.hypot(x,y))
  return new T.Quaternion().setFromEuler(new T.Euler(PI-bank,0,swing,'ZXY'))
}

export function impactGrip(pose,height){
  return pose.grip.clone().multiply(V(1,.906,1)).sub(V(0,height,pose.reach))
}

export function fitClub(holder,pose,grip,heel){
  // Keep the shaft on the holder's Y axis. A player can roll the club
  // about that axis while the palms and the shaft stay still.
  const shaft=heel.clone().sub(grip).normalize()
  const align=new T.Quaternion().setFromUnitVectors(shaft,up)
  for(const part of holder.children){
    part.position.sub(grip).applyQuaternion(align)
    part.quaternion.premultiply(align)
  }
  const fit={alignment:align.invert()}
  setDelivery(fit,pose)
  return fit
}

// Keep a single rigid club. A change in shaft lean or swing plane
// rotates the whole assembly about the point of contact.
export function setDelivery(fit,pose){
  fit.inverse=frame(pose,V(1,.906,1)).invert()
  if(pose.delivery)fit.inverse.multiply(pose.delivery)
  fit.inverse.multiply(fit.alignment)
}

export function holdClub(holder,fit,pose,scale){
  const motion=frame(pose,scale).multiply(fit.inverse)
  if(pose.hinge&&fit.blade)motion.multiply(new T.Quaternion().setFromAxisAngle(fit.blade,pose.hinge))
  const axis=up.clone().applyQuaternion(motion)
  const carry=pose.carryByShaft??(pose.deliveryType&&pose.palm?1:0)
  if(carry){
    // During a carry, key the shaft directly. Blend the change as the
    // player slides the handle through the hands.
    const to=pose.shaft.clone().multiply(scale).normalize()
    axis.lerp(to,Number(carry)).normalize()
    motion.premultiply(new T.Quaternion().setFromUnitVectors(up.clone().applyQuaternion(motion),axis))
  }
  setRigidMatrix(holder,motion,scale)
  return axis.divide(scale).normalize()
}

function setRigidMatrix(holder,motion,scale,length=1){
  // Cancel the nonuniform scale of the figure *before* the rigid
  // rotation. A conventional TRS matrix would scale the club instead.
  holder.matrixAutoUpdate=false
  holder.matrix.makeScale(1/scale.x,1/scale.y,1/scale.z)
    .multiply(new T.Matrix4().makeRotationFromQuaternion(motion))
    .scale(V(1,length,1)).setPosition(holder.position)
  holder.matrixWorldNeedsUpdate=true
}

// The three-wood inspection tracks the line from the grip to the ball.
// Keep the ball at Y=1 in this frame, while the real shaft runs to the
// heel. Shorten the player's reach when the ball is lower on the face.
export function fitRay(holder,pose,origin,grip,heel){
  const inverse=frame(pose,V(1,.906,1)).invert()
  const axis=heel.clone().sub(grip).normalize().applyQuaternion(inverse)
  const offset=grip.clone().sub(origin).applyQuaternion(inverse)
  const shaftScale=origin.length()
  for(const part of holder.children){
    part.geometry.translate(-origin.x,-origin.y,-origin.z)
      .applyQuaternion(inverse).scale(1,1/shaftScale,1)
  }
  return {axis,offset,shaftScale}
}

// Preserve the authored twist while moving from the rig to an
// orthonormal frame in metres. The putter uses the shaft axis directly.
export function holdShaft(holder,rotation,scale,fit){
  holder.quaternion.copy(rotation)
  const shaft=up.clone().applyQuaternion(rotation)
  const motion=frame({shaft,clubQ:rotation},scale)
  setRigidMatrix(holder,motion,scale,fit.shaftScale)
  if(!fit.axis)return
  return {
    axis:fit.axis.clone().applyQuaternion(motion).divide(scale).normalize(),
    grip:fit.offset.clone().applyQuaternion(motion).divide(scale).add(holder.position)
  }
}

// Cross sections run from the butt cap towards the head. Keep the
// markings in the shaft's own coordinates while the golfer turns it.
export function turnedPart(start,end,profile){
  const axis=end.clone().sub(start)
  const length=axis.length()
  const rotation=new T.Quaternion().setFromUnitVectors(up,axis.normalize())
  const geometry=panel(28,profile.length-1,(u,v)=>{
    const [distance,radius]=profile[Math.round(v*(profile.length-1))]
    const a=2*PI*u
    return V(radius*sin(a),distance*length,radius*cos(a)).applyQuaternion(rotation).add(start).toArray()
  })
  const uv=geometry.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setY(i,profile[Math.round(uv.getY(i)*(profile.length-1))][0])
  return geometry
}

export function rubberGrip(holder,grip,heel){
  const axis=heel.clone().sub(grip).normalize()
  const start=grip.clone().addScaledVector(axis,-.132)
  const end=grip.clone().addScaledVector(axis,.14)
  const handle=turnedPart(start,end,[
    [0,0],[0,.011],[.002,.0136],[.007,.0146],[.017,.0148],[.025,.0145],
    [.033,.0137],[.16,.01335],[.42,.0126],[.71,.01195],[.966,.0114],
    [.98,.0117],[.995,.0117],[1,.011],[1,0]
  ])
  const material=new T.MeshStandardMaterial({color:0x1d1e1f,roughness:.78})
  mesh(holder,handle,surface(material,'club-grip',`
    float band=1.-smoothstep(.002,.004,min(abs(cut.y-.028),abs(cut.y-.963)));
    vec2 kern=cut*vec2(19.,64.);
    kern.x+=.5*floor(kern.y);
    float visible=1.-smoothstep(.31,.82,length(fwidth(kern)));
    float dimple=1.-smoothstep(.15,.26,length(fract(kern)-.5));
    float cord=step(.05,cut.y)*step(cut.y,.94)*visible;
    diffuseColor.rgb*=1.-.45*cord*dimple;
    diffuseColor.rgb+=.29*band;
  `,'','',`
    vec4 cordage=bumps(rest*vec3(1500.));
    normal=bend(normal,cordage.yzw*.16*(1.-smoothstep(.0004,.0022,grainSize())));
  `))
}
