import * as T from 'three'
import { smooth } from '../game/physics.js'
import { swingPose } from './swing.js'
import { mesh,box } from './common.js'
import { eagleWalk, bagPosition } from './highlight.js'
import { Golfer } from './golfer.js'

const V=(...args)=>new T.Vector3(...args)
const Y=V(0,1,0)
const Q=(pitch,yaw,roll)=>new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,roll,'YXZ'))
const mix=T.MathUtils.lerp

export function openingCamera(camera,f){
  // Marker separation grows from 244 to 370 px as the dolly advances.
  const t=f/295
  const focal=1030.92+300*t
  const d=15.076-2.192*t-.561*t*t,h=1.82
  const pitch=Math.atan((295-180)/focal)-Math.atan2(h-.054,d)
  camera.position.set(.041,h,d)
  camera.rotation.set(pitch,0,0,'YXZ')
  camera.fov=2*Math.atan(180/focal)*180/Math.PI
}

// Body space faces +Z. The trailing foot lifts off the toe while the
// other leg bears weight. Left and right hands have independent targets
// until they join on the club. All poses are functions of absolute time.
export function walkIn(r,f,caddie=false){
  const p=swingPose(-1,r.club,r.type,r.power,r.origin.y)
  const ready=caddie?0:smooth(108,149,f)
  const turn=caddie?0:smooth(106,133,f)
  const carry=caddie?smooth(21,48,f)*(1-smooth(57,78,f)):0
  const travel=caddie?smooth(27,77,f):smooth(64,135,f)
  const walk=caddie?smooth(20,32,f)*(1-smooth(62,76,f)):
    .6*(1-smooth(11,23,f))+smooth(58,74,f)*(1-smooth(119,138,f))
  const phase=(f-(caddie?26:57))*Math.PI/(caddie?16:18)
  const stride=Math.sin(phase)*walk
  const wave=caddie?0:smooth(6,15,f)*(1-smooth(15,24,f))
  const practice=caddie?0:smooth(62,84,f)*(1-smooth(110,134,f))
  const sway=Math.cos(phase)*walk
  const y=.982-.034*stride*stride-.032*carry
  const given=p.grip.clone()
  p.pelvis.lerpVectors(V(.034*sway,y,0),p.pelvis.clone(),ready)
  const pitch=.055+.08*carry+.11*practice
  const neck=Q(pitch+.02,-.07*stride-.16*practice,.14*carry)
  p.hipQ.slerp(Q(.023,.14*stride,0),1-ready)
  p.torsoQ.slerp(Q(pitch,-.12*stride-.19*practice,-.21*carry),1-ready)
  p.neckQ.slerp(neck,1-ready)
  p.headQ.slerp(Q(.08+.21*practice,-.18*turn-.12*wave,-.08*carry),1-ready)
  p.stance=mix(caddie?.114+.052*travel:.062+.041*walk,p.stance,ready)
  p.scale=caddie?V(.84,.865,.87):V(mix(.89,1,ready),mix(.862,.906,ready),1)
  const club=V(-.246,.832,.135-.18*stride).lerp(V(.026,1.155,.516),practice)
  p.grip.lerpVectors(club,given,ready)
  const shaft=V(-.006,-.78,.53+.17*stride).normalize()
  shaft.lerp(V(.21,.43,.88).normalize(),practice).normalize()
  p.shaft.lerp(shaft,1-ready).normalize()
  p.shaftLength=mix(.94,p.shaftLength,ready)
  const left=V(.255,.829,.127+.21*stride).lerp(V(.694,1.36,.078),wave)
  left.lerp(club.clone().addScaledVector(p.shaft,-.04),practice)
  const right=V(-.245,.827,.14-.21*stride)
  if(caddie){
    left.lerp(V(.158,1.025,.37),smooth(62,87,f))
    right.lerp(V(-.355,1.07,-.098),carry).lerp(V(-.164,1.12,.326),smooth(61,79,f))
  }
  p.palm=(sign,palm)=>{
    const target=sign>0?left:caddie?right:club
    return palm.lerp(target,1-ready)
  }
  p.step=(sign,ankle,q)=>{
    const drive=sign*Math.sin(phase)
    const swing=walk*Math.max(0,sign*Math.cos(phase))
    const travel=drive*walk*.34
    ankle.z+=travel+sign*.19*(1-smooth(68,85,f))*(caddie?0:1)
    ankle.y+=swing*.103
    ankle.x+=sway*.032-sign*.044*(1-smooth(68,85,f))*(caddie?0:1)
    q.multiply(Q(swing*(.24-.51*drive),0,0))
  }
  const end=V(0,0,0).addScaledVector(V(0,0,1).applyAxisAngle(Y,Math.PI/2-r.aim),-p.reach)
  p.origin=caddie ? V(.535+.495*travel,0,2.05+1.09*travel) :
    V(-.275-.191*smooth(8,41,f)-.176*travel,0,2.12+.1*smooth(16,55,f)-1.882*travel).lerp(end,turn)
  p.yaw=caddie ? Math.PI+.34*carry : mix(Math.PI+.22*(1-turn),Math.PI/2-r.aim,turn)
  p.back=0
  p.follow=0
  return p
}

function bib(torso){
  const canvas=document.createElement('canvas')
  canvas.width=384
  canvas.height=448
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#eceee7'
  ctx.fillRect(0,0,384,448)
  ctx.strokeStyle='#243842'
  ctx.lineWidth=8
  ctx.strokeRect(4,4,376,440)
  ctx.lineWidth=4
  ctx.strokeRect(36,92,312,83)
  ctx.textAlign='center'
  ctx.font='600 50px Arial'
  ctx.fillStyle='#25343c'
  ctx.fillText('WOODS',192,151)
  ctx.font='italic 900 59px Arial'
  ctx.fillStyle='#a02e26'
  ctx.fillText('2K',153,335)
  ctx.fillStyle='#103154'
  ctx.fillText('25',233,335)
  const back=canvas.cloneNode()
  back.getContext('2d').drawImage(canvas,0,0)
  const map=new T.CanvasTexture(back)
  map.colorSpace=T.SRGBColorSpace
  const fabric=new T.MeshStandardMaterial({map,side:T.DoubleSide})
  const geo=new T.PlaneGeometry(.475,.59,20,15)
  const pos=geo.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i)
    pos.setX(i,x*(.92+y*.48))
    pos.setZ(i,.005*Math.cos(33*x)+.024-.99*x*x+.009*Math.sin(13*y))
  }
  geo.computeVertexNormals()
  const body=mesh(torso,geo,fabric,0,.286,-.139)
  body.rotation.y=Math.PI
  ctx.fillStyle='#e0e6e7'
  ctx.fillRect(0,0,384,448)
  ctx.fillStyle='#283956'
  ctx.font='bold italic 94px Arial'
  ctx.fillText('25',257,231)
  ctx.fillStyle='#b33229'
  ctx.fillText('2K',132,231)
  ctx.strokeStyle='#162c3d'
  ctx.strokeRect(3,4,378,440)
  const frontMap=new T.CanvasTexture(canvas)
  frontMap.colorSpace=T.SRGBColorSpace
  const front=mesh(torso,geo,new T.MeshStandardMaterial({map:frontMap,side:T.DoubleSide}),0,.286,.186)
  front.rotation.x=-.053
}

function golfBag(parent){
  const group=new T.Group()
  parent.add(group)
  const vinyl=new T.MeshStandardMaterial({color:0x171b23,roughness:.38})
  const leather=new T.MeshStandardMaterial({color:0x474a4e,roughness:.52})
  const steel=new T.MeshStandardMaterial({color:0xc8cbd2,roughness:.21,metalness:.62})
  mesh(group,new T.CylinderGeometry(.147,.112,.92,22),vinyl,0,.49,0)
  for(const y of [.043,.21,.67,.945]){
    const r=.122+.036*y
    mesh(group,new T.CylinderGeometry(r,r,.041,22),leather,0,y,0)
  }
  for(const side of [-1,1]){
    const pocket=mesh(group,new T.SphereGeometry(1,16,12),leather,side*.113,.387,0)
    pocket.scale.set(.066,.262,.093)
  }
  for(let i=0;i<12;i++){
    const a=i*2.4,d=.031*Math.sqrt(i+1)
    const height=1.03+i*.013,x=d*Math.cos(a),z=d*Math.sin(a)
    mesh(group,new T.CylinderGeometry(.005,.006,.33,6),steel,x,height-.165,z)
    const head=box(group,i>8?vinyl:steel,x,height,z,.071,.031,.029)
    head.rotation.set(.17,a,.48)
  }
  return group
}

export class Caddie {
  constructor(scene,asset){
    this.actor=new Golfer(scene,asset,true)
    this.bag=golfBag(scene)
    bib(this.actor.bones.torso)
  }
  update(r,frame){
    const fourth=frame>=8312&&frame<8634
    const clip=r.replay?.highlight
    const walk=clip?.scene==='walk'
    const show=frame!=null && (frame<292||fourth||walk)
    this.actor.root.visible=this.bag.visible=show
    if(!show)return
    const p=walk?eagleWalk(r,clip.age,true):fourth?fourthWalk(r,frame,true):walkIn(r,frame,true)
    this.actor.update(r.origin,r.aim,r.club,r.type,-1,r.power,0,p)
    this.actor.club.visible=false
    if(walk){
      this.bag.position.copy(bagPosition(r.course))
      this.bag.rotation.z=-.052
      return
    }
    if(fourth)frame=(frame-8320)*.84
    const t=smooth(24,66,frame),carry=smooth(21,48,frame)*(1-smooth(53,73,frame))
    this.bag.position.copy(p.origin)
    this.bag.position.x+=.022+.485*carry
    this.bag.position.z-=.169-.034*t
    this.bag.position.y+=.102*carry
    this.bag.rotation.z=.422*carry
  }
}

// Repeat the walk-in from the raised camera by the fourth tee. The
// gestures and footfalls use local time, starting on the fade out of black.
export function fourthWalk(r,frame,caddie=false){
  const age=frame-8320
  const t=caddie?smooth(20,79,age):smooth(41,157,age)
  const clock=caddie?Math.min(91,age*.84):age<51?age*.98:50+(age-51)*.87
  const pose=walkIn(r,Math.max(0,clock),caddie)
  const address=V(-pose.reach*Math.cos(r.aim),0,-pose.reach*Math.sin(r.aim))
  if(caddie){
    pose.origin.set(.61+1.63*t,0,1.04+.57*t)
    pose.yaw=Math.PI-.88*Math.sin(Math.PI*t)+.51*t
  }else{
    const turn=smooth(116,163,age)
    pose.origin.lerpVectors(V(-.13,0,1.02),address,t)
    pose.yaw=mix(Math.PI+.58*(1-turn),Math.PI/2-r.aim,turn)
    const wave=smooth(7,26,age)*(1-smooth(29,55,age))+smooth(77,94,age)*(1-smooth(98,118,age))
    const step=pose.palm
    pose.palm=(sign,point)=>{
      const hand=step(sign,point)
      if(sign>0)hand.lerp(V(.69,1.26,.19),wave)
      return hand
    }
  }
  return pose
}

export function fourthCamera(camera,frame){
  const t=smooth(8325,8639,frame)
  camera.position.set(-6.17+.75*t,5.94+.34*t,9.31+.61*t)
  camera.rotation.set(-.28+.012*t,-.425+.004*t,0,'YXZ')
  camera.fov=2*Math.atan(180/621)*180/Math.PI
}
