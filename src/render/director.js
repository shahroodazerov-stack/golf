import { Vector3 } from 'three'
import { clamp, smooth } from '../game/physics.js'

const v=(...args)=>new Vector3(...args)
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
  camera.rotation.set(pitch,-aim-.02165,0)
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
    }else if(!r.putt && t>Math.min(5.33,r.predicted.time*.48,r.distance*.036)){
      const ground=c.height(ball.x,ball.z)
      const h=Math.max(0,ball.y-ground)
      const rise=clamp(h*.6+4,4,19)
      const k=smooth(0,2.4,elapsed-(r.ball.firstBounce??r.predicted.events[0]?.time??4))
      const behind=at(ball,-rise-1.7,2.3,(1-k)*(rise*1.37)+k*1.12)
      behind.y=Math.max(behind.y,c.height(behind.x,behind.z)+.84)
      framing(behind,at(ball,.09,0,k*.5),39-k*11)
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
