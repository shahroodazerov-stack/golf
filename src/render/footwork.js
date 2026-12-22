import { Euler, Quaternion, Vector3 } from 'three'
import { smooth } from '../game/physics.js'
import { takeStance } from './stance.js'

// The film cuts away soon after a stroke and comes back with the club
// already behind the ball. In a live round the camera stays, so the player
// has to walk into the stance and come up out of the finish on their feet.
const V=(...args)=>new Vector3(...args)
const Q=(x,y,z)=>new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ'))
const up=V(0,1,0)
const ANKLE=.078
const mix=(a,b,t)=>a+(b-a)*t

// Where a shoe stands at address. The trailing one pivots on its toe as
// the heel comes up.
export function footAt(sign,stance,lift=0){
  const yaw=sign*.125,toe=V(0,-.075,.207)
  const rotation=Q(1.34*lift,yaw+lift*1.5,0)
  const ankle=V(sign*stance,ANKLE,.03).add(toe.clone().applyAxisAngle(up,yaw)).sub(toe.applyQuaternion(rotation))
  return {ankle,rotation}
}

// The same with the small shifts of the measured pose.
function stand(pose,sign,lift){
  const foot=footAt(sign,pose.stance,lift),rest=foot.ankle.y
  pose.step?.(sign,foot.ankle,foot.rotation)
  foot.air=Math.max(0,foot.ankle.y-rest)
  return foot
}

// Swing a foot from one print to the next. It leaves by the toe, passes
// low over the turf and lands on the heel.
function swing(from,to,t,lift){
  const s=smooth(.1,.94,t),air=smooth(0,.36,t)*(1-smooth(.56,1,t))
  const ankle=from.ankle.clone().lerp(to.ankle,s)
  ankle.y+=lift*air
  const pitch=.36*air*(1-1.7*s)
  // The toe is up again before the foot comes down.
  return {ankle,air:mix(from.air??0,to.air??0,s)+lift*air,rotation:from.rotation.clone().slerp(to.rotation,smooth(.04,.72,t)).multiply(Q(pitch,0,0))}
}

// Some measured poses work their joints out on demand.
const joints=(pose,value)=>Object.defineProperty(pose,'bends',{value,writable:true,enumerable:true,configurable:true})

const print=(x,z,yaw)=>({ankle:V(x,ANKLE,z),rotation:Q(0,yaw,0)})
// Lower the hips while a step is too long for a leg. Its knee never locks,
// which would snap it forward and back.
const LEG=.439+.464
function excess(pose,shift,feet,flex,fall){
  let drop=0
  for(const [i,sign] of [1,-1].entries()){
    const hip=V(sign*.114715,-.005209,-.011326).applyQuaternion(pose.hipQ).add(pose.pelvis).add(shift)
    const a=feet[i].ankle,flat=Math.hypot(hip.x-a.x,hip.z-a.z)
    const over=hip.y-a.y-fall(a)-Math.sqrt(Math.max(.01,(LEG-flex)**2-flat*flat))
    drop+=.012*Math.log1p(Math.exp(Math.min(40,over/.012)))
  }
  return drop
}

// How far the ground under a shoe lies above the root.
const falls=(pose,r,ground)=>{
  const scale=pose.scale??V(1,.906,1),yaw=Math.PI/2-r.aim
  return ankle=>{
    const p=V(ankle.x*scale.x,0,ankle.z*scale.z-pose.reach).applyAxisAngle(up,yaw).add(r.origin)
    const h=r.course.height(p.x,p.z)
    return Number.isFinite(h)?(h-ground)/scale.y:0
  }
}

// Every stroke was filmed on nearly level ground. Where a shoe stands well
// below the ball the hips go down after it, and the arms fold to suit. The
// hands stay level with the ball near impact and with the chest above that.
export function lean(pose,r,ground){
  if(pose.origin||!pose.stance)return pose
  const feet=[stand(pose,1,0),stand(pose,-1,pose.heel??0)],none=V(0,0,0),fall=falls(pose,r,ground)
  // On a hill the player settles square to it: hips and shoulders follow the
  // line of the feet about half way. The swing then comes up level.
  const prints=[1,-1].map(sign=>{
    const {ankle}=footAt(sign,pose.stance)
    ankle.x-=pose.set??0
    return ankle
  })
  const hill=Math.atan((fall(prints[0])-fall(prints[1]))/(prints[0].x-prints[1].x))
  const tip=.55*Math.max(-.27,Math.min(.27,hill))*(1-smooth(.1,.8,r.swingTime))
  if(Math.abs(tip)>1e-4){
    pose.hipQ.premultiply(Q(0,0,tip))
    pose.torsoQ.premultiply(Q(0,0,tip))
  }
  const drop=excess(pose,none,feet,.004,fall)-excess(pose,none,feet,.004,()=>0)
  if(drop<=0)return pose
  pose.pelvis.y-=drop
  pose.grip.y-=drop*smooth(.86,1.3,pose.grip.y)
  return pose
}

const KNEE=heel=>Math.atan2(.12+heel*2.9,1-heel*.87)

// Move the whole figure over the ground while both shoes stay where they
// were put down. Everything the measured pose says about the arms, the
// chest and the club is told from the root, so it travels along untouched.
function carry(pose,r,ground,shift,feet,flex,share,knees){
  const yaw=Math.PI/2-r.aim
  const scale=pose.scale??V(1,.906,1)
  shift.y-=share*excess(pose,shift,feet,flex,falls(pose,r,ground))
  pose.afoot=true
  pose.air=feet.map(f=>f.air??0)
  pose.kneeEase=.004*share
  const moved=shift.clone().multiply(scale)
  pose.origin=V(0,0,-pose.reach).add(moved).applyAxisAngle(up,yaw).add(r.origin)
  pose.origin.y=ground+moved.y
  pose.yaw=yaw
  pose.step=(sign,ankle,q)=>{
    const foot=feet[sign>0?0:1]
    ankle.copy(foot.ankle).sub(shift)
    q.copy(foot.rotation)
  }
  if(knees){
    const [el,er,kl=0,kr=0]=pose.bends??[]
    const turn=(sign,k,w)=>mix(k,-(knees.toward-KNEE(sign>0?0:pose.heel)),w)
    joints(pose,[el,er,turn(1,kl,knees.lead),turn(-1,kr,knees.trail)])
  }
  return pose
}

// Once the ball is well away the trailing foot comes up beside the other,
// the leading foot turns after it and the knees straighten.
export const STEP_UP=1.55
const FACING=1.13
export function stepUp(pose,r,ground,age){
  if(age<=0)return pose
  const {stance,heel}=pose
  const trail=(age-.1)/.68,lead=(age-.86)/.5
  const s=smooth(0,1,trail),l=smooth(0,1,lead)
  // Both feet square to the way the player looks, a hand's width apart.
  const line=stance-(pose.set??0)
  const left=print(line+.035,.005,FACING+.19),right=print(line-.075,.245,FACING-.17)
  const feet=[
    swing(stand(pose,1,0),left,lead,.05),
    swing(stand(pose,-1,heel),right,trail,.045)
  ]
  // The hips stay over the foot that carries the weight.
  const w=smooth(0,1.2,age)
  const over=left.ankle.clone().lerp(right.ankle,.44+.2*Math.sin(Math.PI*Math.min(1,Math.max(0,lead))))
  const goal=V(over.x-.03*Math.sin(FACING),.958,over.z-.03*Math.cos(FACING))
  const shift=goal.sub(pose.pelvis).multiplyScalar(w)
  // The knee bends to let the foot through before the hips have risen.
  shift.y-=.012*Math.sin(Math.PI*Math.min(1,Math.max(0,trail)))
  pose.heel=heel*(1-s)
  const flex=.01+.024*smooth(0,.3,age)*(1-smooth(.75,1.5,age))
  return carry(pose,r,ground,shift,feet,flex,smooth(0,.4,age),{toward:FACING,lead:l,trail:s})
}

// The walk into the stance. The player stands behind the ball looking down
// the line, steps in with the trailing foot, then the leading one, and sets
// the club down while the hips fold.
export const STEP_IN=1.75
export function stepIn(pose,r,ground,age){
  if(age>=STEP_IN)return pose
  const rest=1-smooth(.1,1.5,age),fold=1-smooth(.32,1.42,age)
  const gaze=1-smooth(.42,1.05,age),lower=1-smooth(.5,1.6,age)
  const {stance}=pose,back=r.putt?.24:.33
  const starts=[print(.1,-back-.05,.36),print(-.17,-back+.02,-.02)]
  const [left,right]=[1,-1].map(sign=>stand(pose,sign,0))
  // The trailing foot is set down close and shuffles out to its place.
  const close=print(-stance*.62-(pose.set??0),.02,-.16)
  const feet=[
    swing(starts[0],left,(age-.52)/.5,.1),
    age<1.08?swing(starts[1],close,(age-.06)/.48,.1):swing(close,right,(age-1.08)/.34,.022)
  ]
  const shift=V(-.045*rest,0,-back*rest)
  // The weight rocks from foot to foot under the steps.
  shift.x+=.03*Math.sin(Math.PI*smooth(.02,.56,age))*-1+.034*Math.sin(Math.PI*smooth(.5,1.06,age))*-1
  shift.y=(.962-pose.pelvis.y)*fold
  pose.pelvis.x*=1-rest
  pose.pelvis.z*=1-fold
  const face=.62*gaze
  pose.hipQ.slerp(Q(.04,face*.5,0),fold)
  pose.torsoQ.slerp(Q(.1,face*.8,-.02),fold)
  pose.neckQ.slerp(Q(.13,face*1.35,0),Math.max(fold,gaze))
  pose.headQ.slerp(Q(.05+.4*(1-gaze),face*1.95,.03*gaze),Math.max(.86*gaze,fold*.9))
  if(pose.bends)joints(pose,pose.bends.map(b=>b*(1-fold)))
  // Hold the club out in front, its head clear of the turf, and let it
  // down behind the ball.
  const hands=V(.02,1.0,.335)
  const drop=Math.min(.8,(hands.y-.24)/Math.max(.5,pose.shaftLength??1))
  const point=V(-.1,-drop,Math.sqrt(1-drop*drop)*.95).normalize()
  const tilt=new Quaternion().slerp(new Quaternion().setFromUnitVectors(pose.shaft.clone().normalize(),point),lower)
  pose.shaft.applyQuaternion(tilt)
  pose.clubQ?.premultiply(tilt)
  pose.grip.lerp(hands,fold)
  pose.grip.z+=.02*Math.sin(Math.PI*lower)
  const flex=.01+.024*smooth(0,.2,age)*(1-smooth(1,1.6,age))
  return carry(pose,r,ground,shift,feet,flex,1-smooth(1.25,STEP_IN,age))
}

// Keeps the time of the walk. A player who starts the swing early hurries.
export class Footwork{
  constructor(){this.age=STEP_IN;this.pace=1}

  update(pose,r,ground,begin){
    takeStance(pose,r,ground)
    lean(pose,r,ground)
    const key=[r.hole,r.strokes,r.origin.x,r.origin.z].join()
    if(r.address&&this.key!==key){
      this.key=key
      this.age=0
      this.pace=1
    }else if(this.clock!==undefined){
      const dt=Math.max(0,r.time-this.clock)
      this.pace+=((r.state==='aim'?1:3.6)-this.pace)*(1-Math.exp(-14*dt))
      this.age+=dt*this.pace
    }
    this.clock=r.time
    if(!r.ball)return stepIn(pose,r,ground,this.age)
    if(r.ball&&!r.putt)return stepUp(pose,r,ground,r.swingTime-begin)
    return pose
  }
}
