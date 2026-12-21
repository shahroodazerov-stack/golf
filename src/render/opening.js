import * as T from 'three'
import { smooth } from '../game/physics.js'
import { swingPose } from './swing.js'
import { mesh,box } from './common.js'
import { finishWalk } from './turn.js'
import { eagleWalk, bagPosition } from './highlight.js'
import { firstCaddie,firstPlayer } from './arrival.js'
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
  if(r.course.number===1)return caddie?firstCaddie(r,f):firstPlayer(r,f)
  const p=swingPose(-1,r.club,r.type,r.power,r.origin.y-r.course.height(r.origin.x,r.origin.z))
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
  ctx.fillStyle='#b0bfc2'
  ctx.fillRect(0,0,384,448)
  ctx.strokeStyle='#243842'
  ctx.lineWidth=16
  ctx.strokeRect(4,4,376,440)
  ctx.lineWidth=7
  ctx.strokeRect(36,84,312,77)
  ctx.textAlign='center'
  ctx.font='700 53px Arial'
  ctx.fillStyle='#25343c'
  ctx.fillText('WOODS',192,141)
  ctx.font='italic 900 83px Arial'
  ctx.fillStyle='#95251f'
  ctx.fillText('2K',147,305)
  ctx.fillStyle='#103154'
  ctx.fillText('25',237,305)
  const back=canvas.cloneNode()
  back.getContext('2d').drawImage(canvas,0,0)
  const map=new T.CanvasTexture(back)
  map.colorSpace=T.SRGBColorSpace
  const fabric=new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.94})
  map.anisotropy=4
  const geo=new T.PlaneGeometry(.505,.606,32,28)
  const pos=geo.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i)
    const u=x+.046*y
    const fold=.008*Math.sin(35*u+.77*Math.cos(9*y))+.004*Math.cos(57*u-1.27*y)
    pos.setX(i,x*(.844+y*.451+.055*smooth(.11,.28,y))*(1.-.105*smooth(.255,.303,Math.abs(y))))
    pos.setY(i,y-.023*smooth(.194,.304,y)*(1-smooth(.0,.232,Math.abs(x))))
    pos.setZ(i,.054-.73*x*x+.008*Math.sin(13*y)+fold*(1.-smooth(.15,.307,y)))
  }
  geo.computeVertexNormals()
  const body=mesh(torso,geo,fabric,0,.288,-.103)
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
  const piping=new T.MeshStandardMaterial({color:0x6f7072,roughness:.69})
  const outer=mesh(group,new T.SphereGeometry(1,18,14),vinyl,0,.291,.096)
  outer.scale.set(.116,.251,.093)
  const strip=box(group,leather,0,.38,.177,.077,.164,.017)
  strip.rotation.x=-.18
  for(const side of [-1,1]){
    const curve=new T.CatmullRomCurve3([V(side*.081,.125,.134),V(side*.102,.26,.147),V(side*.073,.44,.144),V(side*.061,.49,.117)])
    mesh(group,new T.TubeGeometry(curve,12,.004,5),piping)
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
    const eighth=frame>=15739&&frame<16053
    const exchange=frame>=17209&&frame<17365
    const ace=frame>=36959&&frame<37222
    const finish=frame>=36470&&frame<36605
    const show=frame!=null && (ace||finish||frame<292||fourth||walk||eighth||exchange)
    this.actor.root.visible=this.bag.visible=show
    if(!show)return
    const p=ace?seventeenthWalk(r,frame,true):finish?finishWalk(r,frame,true):exchange?handoff(r,frame,true):eighth?eighthWalk(r,frame,true):walk?eagleWalk(r,clip.age,true):fourth?fourthWalk(r,frame,true):walkIn(r,frame,true)
    this.actor.update(r.origin,r.aim,r.club,r.type,-1,r.power,0,p)
    this.actor.club.visible=false
    if(p.bag){
      this.bag.position.copy(p.bag)
      this.bag.rotation.z=p.bagTilt
      return
    }
    if(ace){
      this.bag.position.copy(p.origin).add(V(.15,0,-.37))
      this.bag.rotation.z=-.084
      return
    }
    if(finish){
      this.bag.position.copy(p.origin).add(V(-.33,.078,-.136).applyAxisAngle(Y,p.yaw))
      this.bag.rotation.z=.25
      return
    }
    if(exchange){
      this.bag.position.copy(p.origin).add(V(.321,0,.126).applyAxisAngle(Y,1.24))
      this.bag.rotation.z=-.054
      return
    }
    if(eighth){
      const age=frame-15745
      const carry=smooth(41,69,age)*(1-smooth(83,111,age))
      this.bag.position.copy(p.origin).add(V(.082+.239*carry,.096*carry,-.209))
      this.bag.rotation.z=-.24*carry
      return
    }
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

// The camera faces the players from across the eighth tee. The bag
// follows the caddie's right hand as he turns to set it down.
export function eighthWalk(r,frame,caddie=false){
  const age=frame-15745
  const time=caddie?age*.78:age*.74
  const p=walkIn(r,Math.min(150,time),caddie)
  const travel=smooth(38,167,age)
  const ready=smooth(136,201,age)
  if(caddie){
    const t=smooth(45,110,age)
    p.origin.set(.61+.77*t,0,1.98-.45*t)
    p.yaw=2.75+.34*Math.sin(t*Math.PI)-.43*t
  }else{
    const address=V(-p.reach*Math.cos(r.aim),0,-p.reach*Math.sin(r.aim))
    p.origin.lerpVectors(V(.156,0,1.67),address,travel)
    p.yaw=mix(2.91,Math.PI/2-r.aim,smooth(94,155,age))
    const gesture=p.palm
    p.palm=(sign,point)=>{
      gesture(sign,point)
      const sweep=smooth(63,79,age)*(1-smooth(81,115,age))
      if(sign>0)point.lerp(V(.66,1.225,.26),sweep)
    }
    p.scale.x=mix(.89,1,ready)
  }
  p.origin.y=r.course.height(p.origin.x,p.origin.z)
  return p
}

// Reverse view of the approach. Both skeletons solve their elbows against
// the same target in world space during the brief hand contact.
export function handoff(r,frame,caddie=false){
  const c=r.course,age=frame-17209
  const t=smooth(-17,93,age),turn=smooth(48,96,age)
  const contact=smooth(53,70,age)*(1-smooth(76,93,age))
  const pose=eagleWalk(r,age,caddie)
  const x=c.pin.x+(caddie?-1.12:.21-.26*t)
  const z=c.pin.z-(caddie?5.18:.48+4.34*t)
  pose.origin.set(x,c.height(x,z),z)
  pose.yaw=caddie?.29+.23*contact:Math.PI-.12+2.46*turn
  pose.headQ.copy(Q(.04,caddie?.43:-.14+.64*turn,.02))
  pose.torsoQ.copy(Q(.046,.17*turn,.044*contact))
  const right=V(-.25,.823,.131)
  const left=V(.306,.884,.106)
  if(caddie)left.set(.314,.894,.118)
  else{
    pose.grip.copy(left)
    pose.shaft.set(.237,-.23,-.91).normalize()
    pose.shaftLength=.81
  }
  const target=c.pin.clone().add(V(-.52,1.045,-4.76))
  target.sub(pose.origin).applyAxisAngle(Y,-pose.yaw).divide(pose.scale)
  pose.origin.sub(c.pin).applyAxisAngle(Y,1.24).add(c.pin)
  pose.origin.y=c.height(pose.origin.x,pose.origin.z)
  pose.yaw+=1.24
  if(!caddie){
    const step=pose.step
    pose.step=(sign,ankle,rotation)=>{
      step(sign,ankle,rotation)
      const reach=smooth(48,70,age)*(1-smooth(74,99,age))
      ankle.z+=sign*.072*reach
      if(sign<0){
        ankle.y+=.125*reach
        rotation.multiply(Q(.42*reach,0,0))
      }
    }
  }
  pose.palm=(sign,hand)=>{
    if(sign>0)hand.copy(left)
    else hand.copy(right).lerp(target,contact)
  }
  return pose
}

// The caddie has already set the bag down. The player looks across at
// him, turns up the fairway and walks around the white ball to address.
export function seventeenthWalk(r,frame,caddie=false){
  const age=frame-36959
  const p=walkIn(r,caddie?98:Math.min(150,25+.545*Math.max(0,age-22)),caddie)
  if(caddie){
    p.origin.set(1.76,0,1.59)
    p.yaw=3.06+.14*smooth(83,127,age)
    p.headQ.multiply(Q(.04,.66*(1-smooth(73,134,age)),0))
    return p
  }
  const turn=smooth(45,87,age),ready=smooth(188,230,age)
  const travel=smooth(72,225,age)
  p.origin.lerpVectors(V(.779,0,1.56),V(-p.reach,0,0),travel)
  p.origin.z+=1.22*smooth(71,141,age)*(1-smooth(143,223,age))
  p.yaw=mix(1.55+1.94*turn,Math.PI/2-r.aim,ready)
  return p
}
