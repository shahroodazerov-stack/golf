import { Euler, Quaternion, Vector3 } from 'three'
import { clamp, smooth } from '../game/physics.js'

// Nobody stands perfectly still. These motions are laid over the measured
// poses: breath, the slow search for balance, blinks, a look down the line
// and a waggle before a live shot, and eyes that follow the ball. All of
// them depend on the clock alone, so a replay can be wound back.
const rad=Math.PI/180
const turn=new Quaternion(),aimed=new Quaternion(),euler=new Euler(0,0,0,'YXZ')
const at=new Vector3(),unturn=new Quaternion()
const rotation=(x,y,z,out)=>out.setFromEuler(euler.set(x*rad,y*rad,z*rad,'YXZ'))
const chance=n=>{
  const v=Math.sin(n*127.1+31.7)*43758.5453
  return v-Math.floor(v)
}

// One blink about every four seconds, never at an even beat. The lids close
// in a tenth of a second and take twice that to open.
export function blinkAt(clock){
  const beat=Math.floor(clock/3.7)
  let lid=0
  for(const n of [beat-1,beat]){
    const age=clock-(n+.15+.7*chance(n))*3.7
    lid=Math.max(lid,smooth(0,.08,age)*(1-smooth(.11,.29,age)))
  }
  return lid
}

// Share of a repeating routine: rises, holds and falls inside its window.
function routine(clock,period,start,length,ease){
  const u=clock%period-start
  return smooth(0,ease,u)*(1-smooth(length-ease,length,u))
}

export function enliven(pose,r,{live=false,ball=null,root=null}={}){
  const t=r.swingTime,clock=r.time
  pose.solid=live
  const address=r.address&&!(live&&r.state==='charge')
  const after=r.ball?r.ball.time+(r.state==='result'?r.elapsed:0):0
  // Hold the breath through the stroke.
  const calm=address?1:t>0?smooth(1.1,2.6,after):0
  pose.blink=Math.max(pose.blink??0,blinkAt(clock)*(t>-.8&&t<.35?0:1))
  if(!calm&&!ball)return pose
  const breath=Math.sin(clock*(address?1.62:2.3)),deep=address?1:1.7
  const sway=.6*Math.sin(clock*.71+1.3)+.4*Math.sin(clock*1.17)
  pose.torsoQ.premultiply(rotation(-.34*deep*breath*calm,.32*sway*calm,.18*sway*calm,turn))
  pose.pelvis.x+=.0032*sway*calm
  pose.pelvis.z+=.0022*Math.sin(clock*.53)*calm
  pose.pelvis.y+=.0009*breath*calm
  pose.gazeYaw=(pose.gazeYaw??0)+.05*calm*(Math.floor(3*chance(Math.floor(clock*.9)))-1)
  if(address&&live){
    // Look at the target, look back, settle the club and go.
    const look=routine(clock,11.3,4.2,3.4,.75)
    if(look){
      pose.torsoQ.premultiply(rotation(-2.4*look,3.5*look,0,turn))
      pose.neckQ.slerp(rotation(18,46,4,aimed),.72*look)
      pose.headQ.slerp(rotation(9,r.putt?66:74,7,aimed),.94*look)
      pose.gazeYaw+=.2*look
    }
    const waggle=r.putt?0:routine(clock,11.3,8.2,1.9,.35)
    if(waggle&&pose.shaft){
      const angle=-waggle*(3.4+3.1*Math.sin((clock%11.3-8.2)*8.6))
      rotation(-.5*waggle,0,angle,turn)
      pose.shaft.applyQuaternion(turn)
      pose.clubQ?.premultiply(turn)
      pose.grip.x-=.007*waggle*(1+Math.sin((clock%11.3-8.2)*8.6))
    }
  }
  if(ball&&root&&after>.25){
    // Turn the head after the ball. The neck reaches seventy degrees, and
    // the eyes make up the rest.
    at.copy(ball).sub(root.position)
    at.y-=1.6
    at.applyQuaternion(unturn.copy(root.quaternion).invert())
    const flat=Math.hypot(at.x,at.z)
    if(flat>.8){
      const weight=smooth(.5,1.25,after)*(pose.follows??1)
      const yaw=clamp(Math.atan2(at.x,at.z)/rad,-30,104)
      const nod=-clamp(Math.atan2(at.y,flat)/rad,-42,34)
      pose.neckQ.slerp(rotation(nod*.42+4,yaw*.62,0,aimed),.7*weight)
      pose.headQ.slerp(rotation(nod*.86,yaw*.95,0,aimed),.92*weight)
      pose.gazeYaw=clamp((pose.gazeYaw??0)+.05*yaw*rad*weight,-.4,.4)
      pose.gazePitch=clamp((pose.gazePitch??0)-.14*nod*rad*weight,-.3,.3)
    }
  }
  return pose
}
