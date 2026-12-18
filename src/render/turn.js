import {Euler, Quaternion, Vector3} from 'three'
import {smooth} from '../game/physics.js'
import {swingPose} from './swing.js'

const V=(...xyz)=>new Vector3(...xyz)
const Q=(...xyz)=>new Quaternion().setFromEuler(new Euler(...xyz,'YXZ'))
const up=V(0,1,0)

// Push past the player after the downhill miss. The left hand takes the
// putter as his weight shifts and his shoulders turn toward the cup.
export function watchPutt(round,frame){
  const t=smooth(19992,20023,frame),c=round.course
  const p=swingPose(round.swingTime,round.club,round.type,round.power,round.origin.y-c.height(round.origin.x,round.origin.z))
  const old=Math.PI/2-round.aim
  p.yaw=old-1.38*t
  p.origin=round.origin.clone().addScaledVector(V(0,0,1).applyAxisAngle(up,old),-p.reach)
  p.origin.x+=.09*t
  p.origin.y=c.height(p.origin.x,p.origin.z)
  p.pelvis.lerp(V(.016,.982,0),t)
  p.hipQ.slerp(Q(.045,.12,0),t)
  p.torsoQ.slerp(Q(.094,-.11,.062),t)
  p.neckQ.slerp(Q(.058,-.036,0),t)
  p.headQ.slerp(Q(.285,-.122,0),t)
  p.grip.lerp(V(-.26,.865,-.056),t)
  p.shaft.lerp(V(-.68,-.368,-.63),t).normalize()
  p.shaftLength+=t*(.82-p.shaftLength)
  p.palm=(sign,palm)=>palm.lerp(sign<0?p.grip:V(.254,.814,.138),t)
  p.step=(sign,ankle,rotation)=>{
    ankle.z-=sign*.15*t
    ankle.y+=.07*Math.sin(Math.PI*t)
    rotation.multiply(Q(0,.64*t,0))
  }
  return p
}

// A long lens follows the player from the pickup to the gallery salute.
// Pose, gaze and camera share a reference bearing toward the far headland.
export function turnPose(r,frame){
  const age=frame-20635,c=r.course
  const rise=smooth(11,38,age),turn=smooth(32,91,age)
  const go=smooth(92,126,age),walk=smooth(88,115,age)
  const wave=smooth(33,55,age)*(1-smooth(95,111,age))
  const lift=smooth(46,84,age)*(1-smooth(96,109,age))
  const phase=(age-93)*Math.PI/16
  const stride=walk*Math.sin(phase)
  const p=swingPose(-1,r.club,r.type,r.power,0)
  const bearing=.823+.46*smooth(77,167,age)
  const heading=Math.PI-bearing-1.46*turn-.37*go+1.22*(1-rise)
  const advance=.042*Math.max(0,age-91)*walk
  p.origin=c.pin.clone().add(V(-.42+.13*rise+.19*advance,0,.14+.69*advance))
  p.origin.y=c.height(p.origin.x,p.origin.z)
  p.yaw=heading
  p.scale=V(.94,.914,.96)
  p.pelvis.set(.042*stride,.911+.077*rise-.027*stride*stride,0)
  p.hipQ.copy(Q(.45*(1-rise),.16*stride,0))
  p.torsoQ.copy(Q(1.35-1.29*rise,-.06*(1-rise)+.28*wave-.13*stride,.33*(1-rise)))
  p.neckQ.copy(Q(1.29-1.23*rise,-.57*(1-rise),0))
  p.headQ.copy(Q(1.42-1.31*rise+.14*go,-.36*(1-turn)-.13*wave-.32*go,.04*stride))
  p.stance=.161-.05*walk
  p.follow=p.back=p.heel=p.release=0
  p.step=(sign,ankle,q)=>{
    const lift=Math.max(0,sign*Math.cos(phase))*walk
    ankle.z+=sign*(.24*stride+.15*(1-turn))
    ankle.y+=.12*lift
    q.multiply(Q(lift*(.35-.52*sign*stride),0,0))
  }
  const left=V(.388,.462,.32).lerp(V(.254,.833,.046+.22*stride),rise)
  const right=V(-.245,.09,.59).lerp(V(-.44,.926,.11-.23*stride),rise)
  right.lerp(V(-.828+.47*turn,1.52+.233*lift,.23+.279*turn),wave)
  p.palm=(sign,hand)=>hand.copy(sign>0?left:right)
  p.pole=(sign,pole)=>{if(sign<0)pole.lerp(V(-.91,-.27,.35),wave)}
  p.relaxed=age>=42&&age<110
  p.hand=(sign,rotation)=>{
    if(sign<0)rotation.copy(p.relaxed?Q(-.36*lift,-1.18+.94*turn,-.27):Q(.37,.17,.47))
  }
  p.grip.copy(left)
  p.shaft.set(.38-.27*turn,-.23+.4*go-.3*stride,-.91).normalize()
  p.shaftLength=.81
  p.bearing=bearing
  p.retrieved=age>17
  return p
}

export function turnCamera(camera,r,frame){
  const age=frame-20635,p=turnPose(r,frame)
  const rise=smooth(10,55,age),walk=smooth(65,144,age)
  const x=430-199*smooth(13,33,age)+52*smooth(28,89,age)+12*walk
  const y=.60+.71*rise+.032*walk
  const depth=5.52+.57*walk
  const focal=2730-224*walk
  camera.fov=2*Math.atan(180/focal)*180/Math.PI
  camera.rotation.set(-.057+.052*rise+.015*walk,-p.bearing,0,'YXZ')
  const ray=V((x-320)/focal,0,-1).applyQuaternion(camera.quaternion)
  camera.position.copy(p.origin).add(V(0,y,0)).addScaledVector(ray,-depth)
}
