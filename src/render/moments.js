import { Vector3 } from 'three'
import { smooth } from '../game/physics.js'
import { fistPump, pumpCamera, turnPose, turnCamera, pitchReaction, pitchReactionCamera } from './turn.js'

// A broadcast cuts to the player when a shot is over. The film holds three
// such pictures: a raised fist, a wave with the ball back in hand, and a
// long look away after a miss. Each was filmed on one green from one side.
// Turn the whole scene, player and lens together, to suit the place.
const up=new Vector3(0,1,0)
const scenes={
  // First frame of the clip that is shown, and where the clip turns about.
  fist:{from:36,at:r=>r.origin,pose:(r,f)=>fistPump(r,f),lens:(k,r,f)=>pumpCamera(k,r,f+22374)},
  wave:{from:27,at:r=>r.course.pin,pose:(r,f)=>turnPose(r,f+20635),lens:(k,r,f)=>turnCamera(k,r,f+20635)},
  rue:{from:6,at:r=>r.origin,pose:(r,f)=>pitchReaction(r,f),lens:(k,r,f)=>pitchReactionCamera(k,r,f)}
}
// The picture stays with the ball this long after it has stopped.
export const CUT=1.05
const RATE=30

const eye=new Vector3(),head=new Vector3(),spot=new Vector3()
const swivel=(p,centre,turn)=>p.sub(centre).applyAxisAngle(up,turn).add(centre)

// Find a side with a clear view, the sun on the face and the hole in front.
function stage(r,scene,camera,sun){
  const c=r.course,centre=scene.at(r),f=scene.from+45
  scene.lens(camera,r,f)
  const actor=scene.pose(r,f)
  let best=0,least=Infinity
  for(let i=0;i<24;i++){
    const turn=i*Math.PI/12
    eye.copy(camera.position)
    swivel(eye,centre,turn)
    head.copy(actor.origin)
    swivel(head,centre,turn)
    const ground=c.height(head.x,head.z)
    eye.y+=ground-actor.origin.y
    head.y=ground+1.35
    let cost=0
    // Nothing may stand between the lens and the player: no bank, and no
    // branch or trunk.
    for(let k=0;k<12;k++){
      spot.lerpVectors(eye,head,k/12)
      const clear=spot.y-c.height(spot.x,spot.z)
      if(!(clear>.4))cost+=(.4-(clear||0))*4
    }
    cost+=3*(r.day?.grove?.blocked(eye,head)??0)
    const view=Math.atan2(head.x-eye.x,-(head.z-eye.z))
    const light=-(Math.sin(view)*sun.x-Math.cos(view)*sun.z)/Math.max(.01,Math.hypot(sun.x,sun.z))
    cost+=.9*(light-.55)**2
    if(!['Green','Fringe','Fairway','Rough','Tee Box'].includes(c.surface(eye.x,eye.z)))cost+=.3
    if(cost<least-1e-6){least=cost;best=turn}
  }
  return best
}

export class Moments{
  // Which picture belongs to this moment, if any.
  scene(r){
    if(r.replay||r.state!=='result'||!r.moment||r.elapsed<CUT)return null
    return scenes[r.moment]??null
  }

  update(r,camera,sun){
    const scene=this.scene(r)
    if(!scene)return null
    const key=[r.hole,r.strokes,r.moment].join()
    if(this.key!==key){
      this.key=key
      this.turn=stage(r,scene,camera,sun)
    }
    const f=scene.from+(r.elapsed-CUT)*RATE,centre=scene.at(r),turn=this.turn
    const pose=scene.pose(r,f)
    scene.lens(camera,r,f)
    const level=pose.origin.y
    swivel(pose.origin,centre,turn)
    pose.origin.y=r.course.height(pose.origin.x,pose.origin.z)
    pose.yaw+=turn
    swivel(camera.position,centre,turn)
    camera.position.y+=pose.origin.y-level
    const floor=r.course.height(camera.position.x,camera.position.z)+.45
    camera.position.y=Math.max(camera.position.y,floor)
    camera.rotation.y+=turn
    // A tall screen shows less of the width. Open the lens a little.
    camera.fov*=1+.5*smooth(1.3,.6,camera.aspect)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    return pose
  }
}
