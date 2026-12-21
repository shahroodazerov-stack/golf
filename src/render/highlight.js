import { Euler, Quaternion, Vector3 } from 'three'
import { smooth } from '../game/physics.js'
import { samplePath } from './camera-path.js'
import { swingPose } from './swing.js'

const V=(...v)=>new Vector3(...v)
const Q=(x,y,z)=>new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ'))
const ground=(c,x,z)=>V(x,c.height(x,z),z)

// After the eagle the player crosses the first cut. The bag stays put
// through both angles. The last two steps shorten as he turns to his left.
export function eagleWalk(round,age,caddie=false){
  const c=round.course,pin=c.pin
  const t=smooth(-18,87,age),turn=smooth(73,107,age)
  const stride=(1-smooth(55,92,age))*(caddie?0:1)
  const cycle=(age-6)*Math.PI/15.5
  const swing=Math.sin(cycle)*stride,sway=Math.cos(cycle)*stride
  const pump=smooth(9,30,age)*(1-smooth(48,69,age))
  const salute=smooth(17,37,age)*(1-smooth(47,64,age))
  const p=swingPose(-1,round.club,round.type,round.power,0)
  const x=pin.x+(caddie?-1.02:.51-.32*t-.26*Math.sin(t*Math.PI))
  const z=pin.z-(caddie?11.81:5.48+5.54*t)
  p.origin=ground(c,x,z)
  p.yaw=caddie?.246:Math.PI-.076+.16*t+1.17*turn
  p.scale=caddie?V(.84,.865,.87):V(.917,.901,.95)
  p.pelvis.set(.035*sway,.984-.037*swing*swing,0)
  p.hipQ.copy(Q(.023,.16*swing+.13*turn,0))
  p.torsoQ.copy(Q(.069+.023*swing,-.135*swing+.24*pump+.29*turn,.055*pump))
  p.neckQ.copy(Q(.054,.18*turn,0))
  p.headQ.copy(Q(.094+.181*turn,caddie?.33:.39*pump+.54*turn,.04*sway))
  p.stance=caddie?.154:.108+.056*turn
  p.back=p.follow=p.heel=p.release=0
  p.step=(sign,ankle,rotation)=>{
    const lift=Math.max(0,sign*Math.cos(cycle))*stride
    ankle.z+=sign*(.358*swing+.12*turn)
    ankle.y+=.126*lift
    const point=ankle.clone().applyQuaternion(Q(0,p.yaw,0)).add(p.origin)
    ankle.y+=c.height(point.x,point.z)-p.origin.y
    rotation.multiply(Q(lift*(.24-.53*sign*swing),0,0))
  }
  const right=V(-.248,.836,.061-.23*swing),left=V(.251,.831,.113+.19*swing)
  if(caddie){
    right.lerp(V(-.082,1.624,.279),salute)
    left.set(.35,1.04,.17)
  }else left.lerp(V(.317,1.61,.342),pump)
  p.grip.copy(right)
  p.shaft.set(-.192,-.19-.21*swing,-1).normalize()
  p.shaftLength=.87
  p.palm=(sign,point)=>point.copy(sign>0?left:right)
  return p
}

export function bagPosition(c){
  return ground(c,c.pin.x-.47,c.pin.z-11.27)
}

// Tripod behind the first cut. The lens tightens as the ball
// checks and rolls towards the pin. Age, focal length, yaw, tilt.
const chipZoom=[
  [52,703.31,-2.427078,-.129416],[64,780.95,-2.451101,-.133216],
  [78,867.36,-2.473942,-.137139],[95,951.14,-2.497202,-.138846],
  [114,1049.34,-2.518426,-.139977],[128,1114.11,-2.525799,-.139996],
  [137,1149.99,-2.528528,-.140528],[142,1169,-2.5295,-.1408]
]

export function highlightCamera(camera,r,clip){
  if(clip.scene==='retake'){
    if(r.replay.alternate){
      const theta=1.1-1.12*smooth(0,142,clip.age)
      camera.fov=36
      camera.position.copy(r.course.pin).add(V(8.1*Math.sin(theta),3.58,-8.1*Math.cos(theta)))
      camera.lookAt(r.course.pin.clone().add(V(0,.53,-3)))
      return
    }
    const [,f,yaw,tilt]=samplePath(chipZoom,Math.max(52,clip.age))
    camera.rotation.set(tilt,-yaw,0,'YXZ')
    camera.fov=2*Math.atan(180/f)*180/Math.PI
    camera.position.copy(r.course.pin).add(V(8.21716,2.79515,-12.24078))
  }else{
    const pin=r.course.pin,t=smooth(-18,87,clip.age)
    const actor=eagleWalk(r,clip.age).origin
    const eye=camera.position.copy(pin).add(clip.reverse?V(-.036,.91-.13*smooth(36,82,clip.age),2.6):V(3.68,1.24,3.18))
    const d=eye.distanceTo(actor)
    const f=d*(clip.reverse?151:160)
    const yaw=clip.reverse?-.003:Math.atan2(actor.x-eye.x,eye.z-actor.z)-.019
    camera.fov=2*Math.atan(180/f)*180/Math.PI
    camera.rotation.set(clip.reverse?.026:-.025+.021*t,-yaw,0,'YXZ')
  }
}

// The seventeenth is shown twice. The first replay camera sits above
// the tee gallery. The cut at 38233 looks up through the seats before
// tilting down onto the green and losing sight of the ball in the cup.
export function grandstandCamera(camera,r){
  const {frame,alternate}=r.replay
  const pin=r.course.pin
  if(alternate){
    const t=smooth(38100,38379,frame)
    const ball=r.current
    camera.position.copy(ball).add(V(-6.4+3.7*t,1.8+2.3*t,5.8))
    camera.fov=32
    camera.lookAt(ball.clone().lerp(pin,.029))
    return
  }
  if(frame<38233){
    // The replay holds on the same tee markers through impact. Track
    // their separation as the lens widens over the upper landing.
    const t=Math.min(1,Math.max(0,(frame-38117)/71))
    const zoom=t*(1.55-.55*t)-.082*smooth(38210,38233,frame)
    camera.position.set(5.59,4.82,16.03)
    camera.fov=2*Math.atan(180/(523-65*zoom))*180/Math.PI
    camera.rotation.set(.0042,.199,0,'YXZ')
    return
  }
  const drop=smooth(38261,38307,frame)
  const pan=smooth(38300,38371,frame)
  const settle=smooth(38377,38383,frame)
  camera.position.copy(pin).add(V(1.12,2.23,-17.94))
  camera.fov=2*Math.atan(180/(615-64*settle))*180/Math.PI
  camera.rotation.set(1.01-1.061*drop-.015*settle,-3.056-.137*pan-.01*settle,0,'YXZ')
}
