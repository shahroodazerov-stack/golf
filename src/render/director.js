import { Vector3 } from 'three'
import { clamp, smooth } from '../game/physics.js'

const v=(...args)=>new Vector3(...args)
// Chase camera fitted to the first fairway landing. The coordinates describe
// framing relative to the moving ball, in seconds from first ground contact.
// Time, horizontal setback, elevation, screen X/Y in 640x360, pan relative to aim.
const follow=[
  [-2.3,47,20,320,241,-.01],
  [-1.5,35,21.2,320,232,-.01],
  [-.83,22,22,320,201,-.013],
  [-.17,14.7,26,320,200,-.013],
  [0,13.8,25,320,203,-.013],
  [.5,11.8,19,333,146,0],
  [.86,11.6,8.2,342,168,.017],
  [1.17,11.4,3.9,350,188,.029],
  [1.83,10,2.45,369,220,.071],
  [2.5,9.3,2.55,387,232,.106],
  [3.17,9,2.78,393,244,.127],
  [3.83,8.6,3.02,385,257,.15],
  [4.5,8.1,3.24,368,270,.176],
  [5.2,7.5,3.35,341,278,.19],
  [6,7.3,3.38,320,278,.2]
]
function chase(camera,r,elapsed){
  const bounce=r.ball.firstBounce??r.predicted.firstBounce??r.predicted.time
  const sec=clamp(elapsed-bounce,follow[0][0],follow.at(-1)[0])
  const i=Math.max(1,follow.findIndex(k=>k[0]>=sec))
  const a=follow[Math.max(0,i-2)],b=follow[i-1],c=follow[i],d=follow[Math.min(follow.length-1,i+1)]
  const dt=c[0]-b[0],u=(sec-b[0])/dt
  const [,back,height,x,y,pan]=b.map((v,j)=>{
    const left=dt*(c[j]-a[j])/(c[0]-a[0]),right=dt*(d[j]-v)/(d[0]-b[0])
    return v+(c[j]-v)*u*u*(3-2*u)+u*(1-u)*((1-u)*left-u*right)
  })
  const scale=clamp(r.distance/180,.58,1)
  const ball=r.current
  camera.fov=34.4+1.6*smooth(-1.5,-.1,sec)
  // Offset the camera along the inverse projection ray through the target
  // pixel. A moving ball can then travel across the frame during touchdown.
  const focal=180/Math.tan(camera.fov*Math.PI/360)
  const alpha=Math.atan2(height,back)
  camera.rotation.set(Math.atan2(y-180,focal)-alpha,-r.aim-pan,0)
  const ray=v((x-320)*Math.min(1,camera.aspect)/focal,(180-y)/focal,-1)
  ray.applyQuaternion(camera.quaternion).setLength(scale*Math.hypot(back,height))
  camera.position.copy(ball).sub(ray)
  const p=camera.position
  p.y=Math.max(p.y,r.course.height(p.x,p.z)+.85)
}

export function cutTime(r){
  return Math.min(5.35,(r.predicted.firstBounce??r.predicted.time)*.78,r.distance*.036)
}

export function cameraPose(camera,round) {
  const r=round,c=r.course,aim=r.aim,p=r.origin
  const forward=v(Math.sin(aim),0,-Math.cos(aim)),right=v(-forward.z,0,forward.x)
  const t=r.ball?.time??0
  const elapsed=t+(r.state==='result'?r.elapsed:0)
  const portrait=Math.max(1,1.47/camera.aspect)
  const distance=r.putt?4.66:4.34
  const fov=36
  const pitch=-.045+smooth(0,1.04,t)*(r.putt?.01:r.type==='Full'?.071:.063)+.008*smooth(1,4,t)
  const height=c.height(p.x,p.z)
  const at=(point,along,across,up)=>point.clone().addScaledVector(forward,along).addScaledVector(right,across).add(v(0,up,0))
  const framing=(position,look,angle)=>{
    camera.position.copy(position)
    camera.lookAt(look)
    camera.fov=angle
  }
  const tee=at(p,-distance*portrait,-.094,0)
  tee.y=height+1.34
  camera.position.copy(tee)
  camera.rotation.order='YXZ'
  const pan=.012*smooth(.1,1.1,t)
  camera.rotation.set(pitch,-aim-.02165+pan,0)
  camera.fov=fov
  let showPlayer=true
  if(r.scout && r.address){
    const center=r.targetPoint
    const span=clamp(r.distance*.27,4,32)
    const pos=at(center,-span*1.3,0,span*.81)
    pos.y=Math.max(pos.y,c.height(pos.x,pos.z)+3)
    framing(pos,at(center,span*.32,0,0),43)
    showPlayer=false
  }else if(r.ball){
    const ball=r.ball.position
    if(r.putt && t>.44){
      const d=clamp(r.distance*.56,1.65,4.1)
      const behind=at(ball,-d,d*.48,1.19)
      behind.y=Math.max(behind.y,c.height(behind.x,behind.z)+.9)
      framing(behind,at(ball,.54,0,.18),36)
      showPlayer=false
    }else if(!r.putt && t>=cutTime(r)){
      chase(camera,r,elapsed)
      showPlayer=false
    }
  }
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return showPlayer
}

export function toScreen(point,camera){
  const v=point.clone().project(camera)
  return {x:(v.x+1)*50,y:(1-v.y)*50,inFront:v.z<1}
}
