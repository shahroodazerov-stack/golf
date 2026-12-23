import { Quaternion, Vector3 } from 'three'
import { smooth } from '../game/physics.js'

// The film looks straight down the line and cannot say where along it the
// player stood. The measured figures have every ball in the middle of the
// stance. A driver is played off the inside of the leading heel with the head
// well behind it, a wedge from the middle, and the irons in between.

// How far the ball lies ahead of the middle of the stance, from driver to
// putter, in metres.
const ahead=[.2,.135,.105,.095,.08,.065,.055,.042,.03,.02,.012,.008,.004,.055]
// The spine leans away from the target by so many degrees with the long clubs.
const tilt=[8,5.5,3.2,2.8,2.4,2,1.6,1.2,.8,.4,0,0,0,0]
export function ballAhead(club,type,teed=false){
  if(type==='Splash')return .1
  if(type==='Chip')return -.035
  // A tee lets the club meet the ball on the way up.
  return ahead[club.index]+(teed&&club.index===1?.03:0)
}

const BLADE=[.197251,.4815,.0157],REACH=.683,SOFT=.012
const TIP=7.5*Math.PI/180,side=new Vector3(1,0,0)
const roll=new Quaternion(),z=new Vector3(0,0,1),line=new Vector3(),shoulder=new Vector3(),palm=new Vector3(),front=new Vector3()
// A palm keeps this far from the shoulder joint.
const ROOM=.31,WIDE=.5
const over=d=>SOFT*Math.log1p(Math.exp(Math.min(60,(d-REACH)/SOFT)))

// Sets the figure back from the ball as a whole. Where the club meets the
// ball the hands stay as measured. Away from it they travel with the chest.
export function takeStance(pose,r,ground){
  if(pose.origin||!pose.stance||!pose.shaft)return pose
  const back=ballAhead(r.club,r.type,r.teed),t=r.swingTime
  const ball=(r.origin.y-ground)/.906
  line.set(-pose.grip.x,ball-pose.grip.y,pose.reach-pose.grip.z)
  const off=Math.acos(Math.min(1,Math.max(-1,line.dot(pose.shaft)/line.length()/pose.shaft.length())))
  const free=Math.max(smooth(.2,2.6,off),smooth(.04,.34,t))
  pose.pelvis.x-=back
  pose.grip.x-=back*free
  const {step}=pose
  pose.step=(sign,ankle,q)=>{
    step?.call(pose,sign,ankle,q)
    ankle.x-=back
  }
  pose.set=back
  // The measured bunker shot had the ball above the feet. Level with them the
  // same hips would be a deep squat. They rise and move back, and the chest
  // tips over them, so that the shoulders and hands stay where they are.
  if(r.type==='Splash'){
    const w=1-smooth(.06,.5,t),tip=TIP*w,y=BLADE[1]
    const from=line.set(0,y,0).applyQuaternion(pose.torsoQ)
    const up=from.y,ahead=from.z
    pose.torsoQ.premultiply(roll.setFromAxisAngle(side,tip))
    pose.neckQ?.premultiply(roll.setFromAxisAngle(side,tip*.4))
    from.set(0,y,0).applyQuaternion(pose.torsoQ)
    pose.pelvis.y+=up-from.y
    pose.pelvis.z+=.65*(ahead-from.z)
    pose.hipQ?.premultiply(roll.setFromAxisAngle(side,tip*.8))
  }
  const lean=tilt[r.club.index]*(r.type==='Full'?1:0)*(1-.35*smooth(-.16,0,t))*(1-smooth(.08,.6,t))
  if(lean)pose.torsoQ.premultiply(roll.setFromAxisAngle(z,lean*Math.PI/180))
  // Neither arm is longer than it is. Once the ball is away, or before the
  // club comes down to it, the hands give way, as long as both hold the club.
  const give=Math.max(smooth(.15,.6,off),smooth(.004,.03,t))*(1-smooth(0,.6,pose.release??0))
  if(give>0)for(let n=0;n<2;n++)for(const sign of [1,-1]){
    shoulder.set(sign*BLADE[0],BLADE[1],BLADE[2]).applyQuaternion(pose.torsoQ).add(pose.pelvis)
    palm.copy(pose.grip).addScaledVector(pose.shaft,-sign*.043)
    const d=palm.distanceTo(shoulder)
    pose.grip.addScaledVector(shoulder.sub(palm),give*over(d)/d)
  }
  // On its way down from the finish the club must pass before the chest. The
  // straight way can lead a hand through a shoulder, where the elbow flips.
  // The nine iron is twirled past it.
  const down=r.club.index===8?0:smooth(.9,1.5,t)
  if(down>0)for(const sign of [1,-1]){
    const held=sign>0?1:1-smooth(0,.6,pose.release??0)
    shoulder.set(sign*BLADE[0],BLADE[1],BLADE[2]).applyQuaternion(pose.torsoQ).add(pose.pelvis)
    palm.copy(pose.grip).addScaledVector(pose.shaft,-sign*.043).sub(shoulder)
    front.set(0,.35,.937).applyQuaternion(pose.torsoQ)
    const before=palm.dot(front),aside=palm.lengthSq()-before*before
    // A smooth cap over the joint, wide enough that the way round it is calm.
    // The irons touch it only at the shortest swings.
    const cap=ROOM*Math.max(0,1-aside/(WIDE*WIDE))**2
    const near=r.club.index<2?1:smooth(.38,.18,palm.length())
    if(cap)pose.grip.addScaledVector(front,near*down*held*smooth(-.2,.05,before)*.04*Math.log1p(Math.exp((cap-before)/.04)))
  }
  return pose
}
