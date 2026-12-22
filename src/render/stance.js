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
const roll=new Quaternion(),z=new Vector3(0,0,1),line=new Vector3(),shoulder=new Vector3(),palm=new Vector3()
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
  return pose
}
