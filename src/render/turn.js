import {Euler, Quaternion, Vector3} from 'three'
import {smooth} from '../game/physics.js'
import {interpolate,swingPose} from './swing.js'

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

// A three-quarter turn after the wedge. The club stays in the gloved
// hand while the other fist comes up, extends and falls with the step.
export function fistPump(r,age){
  const p=swingPose(-1,r.club,r.type,r.power,0)
  const c=r.course
  const turn=smooth(43,82,age),relax=smooth(86,105,age)
  const lift=1-smooth(80,99,age),reach=smooth(48,66,age)
  const walk=smooth(83,112,age),cycle=(age-87)*Math.PI/16
  const step=Math.sin(cycle)*walk
  const bearing=r.hole===13?-2.88:-2.19
  const x=r.origin.x+.52+.031*Math.max(0,age-67)*walk
  const z=r.origin.z+.32+.14*turn+.011*Math.max(0,age-67)*walk
  p.origin=V(x,c.height(x,z),z)
  p.yaw=-bearing-.12-.95*turn+(r.hole===13?.08:.51)*relax
  p.bearing=bearing
  p.scale=V(.926,.916,.917)
  p.pelvis.set(.023*step,.973-.035*step*step,0)
  p.hipQ.copy(Q(.038,.16*step,0))
  p.torsoQ.copy(Q(.085,-.11*step+.12*lift,.101*Math.sin(.063*age)))
  p.neckQ.copy(Q(.032,-.27*turn,0))
  p.headQ.copy(Q(.172+.088*Math.sin(age*.071),.33-.57*turn+.16*relax,-.21*Math.sin(age*.048)))
  p.stance=.141
  p.follow=p.back=p.heel=p.release=0
  p.step=(sign,ankle,q)=>{
    const lift=Math.max(0,sign*Math.cos(cycle))*walk
    ankle.z+=sign*.27*step
    ankle.y+=.114*lift
    q.multiply(Q(lift*(.31-.52*step*sign),0,0))
  }
  const fist=V(-.151-.055*Math.cos(age*.077),1.565-.074*reach,.382+.146*reach)
  if(r.hole===13)fist.x-=.115
  const right=V(-.249,.851,.108+.21*step).lerp(fist,lift)
  const left=V(.273,.827+.278*relax,.125+.13*relax-.13*step)
  p.grip.copy(left)
  p.shaft.set(-.23+relax*.19,-.76+.64*relax,.42-.92*relax).normalize()
  p.shaftLength=.823
  p.palm=(sign,hand)=>hand.copy(sign>0?left:right)
  p.pole=(sign,pole)=>{if(sign<0)pole.lerp(V(-.65,-.83,.31),lift)}
  p.hand=(sign,q)=>{if(sign<0)q.copy(Q(1.04,.041,.063))}
  return p
}

export function pumpCamera(camera,r,frame){
  const age=frame-22374
  const actor=fistPump(r,age)
  const t=smooth(38,109,age)
  const x=351-16*t,y=1.287-.027*t
  const focal=3226,depth=r.hole===13?7.23:7.51
  camera.fov=2*Math.atan(180/focal)*180/Math.PI
  camera.rotation.set(r.hole===13?-.058:.023,-actor.bearing,0,'YXZ')
  const ray=V((x-320)/focal,0,-1).applyQuaternion(camera.quaternion)
  camera.position.copy(actor.origin).add(V(0,y,0)).addScaledVector(ray,-depth)
}

// At the thirteenth the putter supports the right hand on the way down.
// The player retrieves the ball and acknowledges both sides of the green.
export function salute(r,age){
  const rise=smooth(20,69,age),turn=smooth(31,94,age)
  const first=smooth(78,108,age)*(1-smooth(146,166,age))
  const second=smooth(174,197,age)*(1-smooth(207,243,age))
  const pivot=smooth(140,204,age)
  const walk=smooth(166,227,age)
  const cycle=(age-168)*Math.PI/16
  const stride=Math.sin(cycle)*walk
  const p=swingPose(-1,r.club,r.type,r.power,0)
  const bearing=-2.944+.49*smooth(138,260,age)
  const c=r.course
  p.origin=c.pin.clone().add(V(.65-.29*turn+.011*Math.max(0,age-162)*walk,0,.21-.033*Math.max(0,age-162)*walk))
  p.origin.y=c.height(p.origin.x,p.origin.z)
  p.yaw=-bearing-1.3+1.59*turn-1.42*pivot+.67*smooth(213,261,age)
  p.scale=V(.943,.927,.964)
  p.pelvis.set(.028*stride,.911+.069*rise-.022*stride*stride,0)
  p.hipQ.copy(Q(.42*(1-rise),.121*stride,0))
  p.torsoQ.copy(Q(1.37-1.3*rise,.23*first-.15*stride,-.33*(1-rise)-.134*first))
  p.neckQ.copy(Q(1.36-1.28*rise,.24*(1-rise),0))
  p.headQ.copy(Q(1.51-1.47*rise+.11*second,.35-.46*pivot+.18*first,.04*stride))
  p.stance=.187-.071*walk
  p.follow=p.back=p.heel=p.release=0
  p.step=(sign,ankle,q)=>{
    const lift=Math.max(0,sign*Math.cos(cycle))*walk
    ankle.z+=sign*(.29*stride-.14*(1-turn))
    ankle.y+=.103*lift
    q.multiply(Q(lift*(.33-.46*sign*stride),0,0))
  }
  const left=V(.233,.1,.61).lerp(V(.37,.886,.126+.18*stride),rise)
  const right=V(-.433,.791,.59).lerp(V(-.31,.874,.138-.23*stride),rise)
  left.lerp(V(.878,1.838,.141),first)
  left.lerp(V(.654,1.941,.45),second)
  p.palm=(sign,hand)=>hand.copy(sign>0?left:right)
  p.pole=(sign,pole)=>{if(sign>0)pole.lerp(V(.41,-1,-.18),first+second)}
  p.hand=(sign,q)=>{if(sign>0)q.copy(Q(-.23,-.65,1.19*(first+second)))}
  p.grip.copy(right)
  p.shaft.set(-.03-.19*rise,-1+.71*rise,.12-.94*rise).normalize()
  p.shaftLength=.81
  p.retrieved=age>16
  p.ballHand='handL'
  p.bearing=bearing
  return p
}

export function saluteCamera(camera,r,age){
  const actor=salute(r,age)
  const t=smooth(17,69,age),w=smooth(95,217,age)
  const focal=2840-307*w,depth=5.52+.39*w
  const x=511-173*t-14*w
  const y=.607+.742*t+.012*w
  camera.fov=2*Math.atan(180/focal)*180/Math.PI
  camera.rotation.set(-.056+.106*t,-actor.bearing,0,'YXZ')
  const ray=V((x-320)/focal,0,-1).applyQuaternion(camera.quaternion)
  camera.position.copy(actor.origin).add(V(0,y,0)).addScaledVector(ray,-depth)
}

// The missed pitch cuts to a chest-high close-up. The player drops
// his gaze, turns to the right and opens his palm before looking back.
export function pitchReaction(r,age){
  const p=swingPose(-1,r.club,r.type,r.power,0)
  const nod=smooth(15,36,age)*(1-smooth(40,63,age))
  const glance=smooth(42,77,age)*(1-smooth(153,181,age))
  const pivot=smooth(54,88,age)*(1-smooth(157,186,age))
  const shrug=smooth(76,92,age)*(1-smooth(96,113,age))
  const sigh=smooth(93,132,age)*(1-smooth(138,178,age))
  const breathe=Math.sin(age*.064)
  // His eyelids meet before the brim drops over his eyes. He holds the
  // blink on the way down, then exhales as he turns to the gallery.
  p.blink=smooth(9,11.5,age)*(1-smooth(23,29,age))
  p.jawOpen=.24*smooth(69,84,age)*(1-smooth(113,130,age))
  // The eyes lead the head at both changes of direction.
  p.gazeYaw=-.22*smooth(42,52,age)*(1-smooth(59,78,age))+.16*smooth(154,163,age)*(1-smooth(171,189,age))
  p.gazePitch=.074-.16*nod+.05*sigh
  p.relaxAmount=.28+.72*shrug
  p.bearing=3.01
  p.scale=V(.94,.964,.942)
  p.origin=r.origin.clone()
  p.origin.y=r.course.height(p.origin.x,p.origin.z)
  p.yaw=-p.bearing-.08-.32*pivot
  p.pelvis.set(-.037*pivot,.973+.008*breathe,.017*pivot)
  p.hipQ.copy(Q(.01,-.07*pivot,0))
  p.torsoQ.copy(Q(.052+.065*nod+.017*breathe,-.49*pivot,.017*breathe-.023*shrug))
  p.neckQ.copy(Q(.031+.32*nod,-.78*glance,0))
  p.headQ.copy(Q(.05-.2*(1-smooth(5,27,age))+.55*nod+.09*sigh,-1.153*glance-.091*sigh,.053*breathe-.127*sigh))
  p.stance=.137
  p.follow=p.back=p.heel=p.release=0
  const right=V(-.289,.819,.02).lerp(V(-.312,1.062,.267),shrug)
  const left=V(.265,.832,.071).lerp(V(.136,1.107,.322),shrug)
  p.grip.copy(left)
  p.shaft.set(-.065-.292*shrug,.994-.691*shrug,.052+.84*shrug).normalize()
  // He carries the wedge just below the head. Offset its origin
  // along the shaft so the glove stays fixed on the steel.
  // The polished back of the wedge turns toward the lens as he shrugs.
  p.leftGripRoll=-2.05*shrug
  p.clubRoll=shrug*(2.52+.108*smooth(78,103,age))
  p.shaftLength=.838
  p.grip.addScaledVector(p.shaft,-.591)
  p.palm=(sign,hand)=>hand.copy(sign>0?left:right)
  p.pole=(sign,pole)=>pole.lerp(sign>0?V(.171,-.654,-.472):V(-.026,-.667,-.322),shrug)
  // The open hand continues the forearm line instead of folding back
  // toward the right shoulder when he raises his palm to the gallery.
  p.wrist=(sign,wrist)=>{
    if(sign<0)wrist.addScaledVector(V(.023,-.033,-.007),shrug)
  }
  p.hand=(sign,q)=>{
    if(sign<0)q.copy(Q(1.43,-.26,-.19)).slerp(Q(.19,-1.33,2.36),shrug)
  }
  p.relaxed=true
  return p
}

export function pitchReactionCamera(camera,r,age){
  const actor=pitchReaction(r,age)
  const t=smooth(46,109,age)*(1-smooth(149,190,age))
  const focal=3010
  camera.fov=2*Math.atan(180/focal)*180/Math.PI
  camera.rotation.set(.0473,-actor.bearing,0,'YXZ')
  const ray=V((328-3*t-320)/focal,0,-1).applyQuaternion(camera.quaternion)
  camera.position.copy(actor.origin).add(V(0,1.394,0)).addScaledVector(ray,-6.5)
}

// The sixteenth closes on the pickup. The putter braces the right
// shoulder while the left hand rises past the knee with the ball.
export function finishWalk(r,frame,caddie=false){
  const age=frame-36372,c=r.course
  const rise=smooth(14,49,age)
  const turn=smooth(39,104,age)
  const gaze=smooth(59,84,age)
  const go=smooth(69,98,age)
  const trail=smooth(132,187,age)
  const cycle=(age-72+(caddie?8:0))*Math.PI/16.1
  const pace=caddie?trail:go
  const step=pace*Math.sin(cycle)
  const bearing=-1.18+.27*smooth(80,230,age)
  const p=swingPose(-1,r.club,r.type,r.power,0)
  const along=caddie?3.16+.029*Math.max(0,age-138)*trail:.0425*Math.max(0,age-70)*go
  const side=caddie?-.84:.056
  const offset=V(-along,0,side).applyAxisAngle(up,1.157)
  p.origin=c.pin.clone().add(offset)
  p.origin.y=c.height(p.origin.x,p.origin.z)
  p.bearing=bearing
  p.yaw=caddie?1.31-1.97*trail:2.48-2.53*turn-.54*smooth(119,185,age)
  p.scale=caddie?V(.86,.874,.881):V(.956,.918,.97)
  p.pelvis.set(.025*step,.917+.068*rise-.023*step*step,-.158*(1-rise))
  p.hipQ.copy(Q(.468*(1-rise),.147*step,0))
  p.torsoQ.copy(Q(1.48-1.417*rise,-.047*(1-rise)-.134*step-.17*turn*(1-go),.208*(1-rise)))
  p.neckQ.copy(Q(1.28-1.25*rise,-.28*(1-rise),0))
  const look=smooth(166,185,age)*(1-smooth(209,226,age))
  p.headQ.copy(Q(1.29-1.21*rise-.18*look+.085*(1-gaze),
    caddie?-.52+.55*trail:-.146+.66*turn-.64*gaze+.61*look,.036*step-.062*(1-go)))
  p.stance=.169-.06*pace
  p.back=p.follow=p.heel=p.release=0
  p.step=(sign,ankle,q)=>{
    const lift=Math.max(0,sign*Math.cos(cycle))*pace
    ankle.z+=sign*(.285*step+.15*(1-turn))
    ankle.y+=.14*lift
    q.multiply(Q(lift*(.3-.46*sign*step),0,0))
  }
  const scoop=smooth(2,18,age)
  const left=V(.08,.092,.54).lerp(V(.16,.563,.095),scoop).lerp(V(.268,.831,.085+.225*step),rise)
  const right=V(-.314,.948,.522).lerp(V(-.274,.857,.122-.19*step),rise)
  if(caddie){
    left.set(.342,1.04,.206+.054*step)
    right.set(-.387,.944,.121-.173*step)
  }
  p.palm=(sign,hand)=>hand.copy(sign>0?left:right)
  p.hand=(sign,q)=>{if(sign>0)q.copy(Q(.23,.28,.052))}
  p.grip.copy(right)
  p.shaft.set(-.11-.29*rise,-1+.41*rise,.04-1.02*rise).normalize()
  p.shaftLength=.864
  p.retrieved=!caddie
  p.ballHand='handL'
  return p
}

export function finishCamera(camera,r,frame){
  const age=frame-36372
  const p=finishWalk(r,frame)
  const rise=smooth(11,50,age)
  const pan=smooth(19,43,age)
  const walk=smooth(80,211,age)
  const x=43+216*pan+82*smooth(49,84,age)-14*walk
  const y=.576+.728*rise+.031*walk
  const depth=5.6+.51*rise+.55*walk
  const focal=3390-105*rise-66*walk
  camera.fov=2*Math.atan(180/focal)*180/Math.PI
  camera.rotation.set(-.045+.08*rise+.003*walk,-p.bearing,0,'YXZ')
  const ray=V((x-320)/focal,0,-1).applyQuaternion(camera.quaternion)
  camera.position.copy(p.origin).add(V(0,y,0)).addScaledVector(ray,-depth)
}

// The club comes up in the gloved hand during the dissolve. He looks
// back across his right shoulder, then turns to the stands behind him.
// Frame, pelvis in the 640 x 360 view, pixels per metre of the rig,
// chest, neck and head angles (pitch, yaw, roll), hip yaw and bank,
// right and left arm angles, then shaft direction. Angles in degrees.
const aceMotion=[
  [37694, 436.1,385.4,474.4, 4.7,-14.3,19.6, 3,-23.8,9.6, 7.8,-23.7,3.9, -28,7, -36.1,90.9,-10.6,158.9, -47.2,53.5,-15.8,89.4, 6.1,21.3],
  [37695, 435.2,384.9,474.4, 4,-13.4,19.1, 2.7,-23.6,9.5, 6.4,-23.3,3.4, -28,7, -30.5,89.2,-11.6,153.7, -44.4,46.7,-10.5,84.7, 4.9,20.7],
  [37696, 434,384,474.4, 3.1,-13,18.4, 2.3,-23.3,9.4, 5,-22.8,2.8, -28.1,7, -21.8,83.4,-10.3,144.4, -40.3,39.2,-4.5,79, 3.6,20],
  [37697, 432.6,383.1,474.4, 1.9,-13.2,17.7, 1.9,-23.1,9.3, 3.7,-22.3,2.2, -28.2,7.1, -11.6,74.9,-7.5,132.7, -33.6,31.8,1.8,73.4, 2.4,19.3],
  [37698, 431.2,382.1,474.4, 0.5,-13.9,16.8, 1.5,-22.9,9.2, 2.7,-21.6,1.6, -28.4,7.1, -0.5,64.4,-2.8,121.3, -24.5,25.4,8.7,67.7, 1.7,18.4],
  [37699, 429.6,381.4,474.3, -0.9,-15.2,15.7, 1,-22.7,9, 2,-20.8,0.9, -28.6,7.2, 10.6,52.1,3,112.9, -15.8,20.7,14.7,61.9, 1.9,17.4],
  [37700, 427.5,381.1,474.2, -2.3,-16.7,14.9, 0.6,-22.6,8.7, 1.6,-20.4,0.4, -28.8,7.2, 21.7,38.8,9.9,107.5, -8.7,18,20.4,54.9, 3.4,16.4],
  [37701, 424.7,381,474.1, -3.4,-18.4,14.4, 0.2,-22.7,8.5, 1.6,-20.3,0, -29.1,7.2, 31,26,17.6,103.4, -3.1,16.6,26.4,45.8, 5.9,15.4],
  [37702, 421.7,380.8,474, -4.3,-20.1,14.2, -0.1,-22.9,8.2, 1.6,-20.3,-0.3, -29.5,7.1, 39.1,15.6,28.5,95.7, 1.7,15.5,32.8,35.2, 9.1,14.5],
  [37703, 418.6,380.5,473.9, -5,-21.9,14.1, -0.4,-23.2,7.9, 1.7,-20.1,-0.8, -30,7, 45.2,9.6,43.3,79.7, 5.2,14.9,38.3,24.8, 12.1,13.8],
  [37704, 415.9,380.3,473.7, -5.3,-23.8,14, -0.5,-23.6,7.4, 1.7,-19.7,-1.4, -30.5,6.8, 48.2,7.2,56.6,58.4, 7.3,14.7,42.4,16.2, 14.5,13.2],
  [37706, 411.4,380.2,473.3, -5.3,-27.2,13.9, -0.7,-24.5,6.2, 2,-18.9,-2.6, -31.4,6.4, 48,10,69.6,15.9, 8.5,14.9,47.4,7, 16.6,12.8],
  [37708, 407.6,380.5,472.9, -4.9,-29.5,13.5, -0.7,-25.6,5.2, 2.1,-18.9,-3.4, -32.3,6.1, 47.6,14.5,70.1,-4.4, 9.6,14.3,49.7,6.4, 16.9,13],
  [37710, 403.4,381.3,472.4, -4.7,-30.7,12.7, -0.6,-26.9,4.3, 1.9,-20.4,-4.3, -33.2,5.8, 47.7,16.5,68.8,-5.9, 11.3,13.2,50.8,8.6, 16.9,13.9],
  [37713, 396.9,382.7,471.7, -4.8,-32,12.1, -0.7,-30.3,3.1, 1.9,-26.2,-5.6, -34.9,5.3, 47.9,18.4,67.8,-5.5, 13.2,12.2,52.4,11.9, 17.1,15.7],
  [37718, 384.6,387.3,470.4, -5,-36.6,11.2, -0.9,-37.8,1.7, 2.2,-43.1,-6.3, -38,4.8, 48.8,21.1,65.2,-4.7, 14.6,10.9,54.5,17.2, 17.9,19.2],
  [37723, 369.4,390.3,469.5, -4.4,-41.1,9.9, -1.9,-44.2,0.4, 1.2,-55.6,-6.5, -41.1,4.9, 48.6,23.6,62.9,-4, 15.6,11.9,55,21.2, 19,22.3],
  [37730, 344.5,393.2,468.5, -4.1,-45.9,8.3, -3.8,-50,-0.9, -1.2,-58.5,-6.8, -45.5,5.6, 47.2,25.6,60.2,-3.2, 16.2,13.2,52.7,25.5, 16.5,23.4],
  [37737, 316.4,394.2,468, -4.8,-49.4,7.7, -5.1,-54.2,-1.2, -2.6,-63.1,-6.5, -49.3,6.9, 47.4,24.8,58.5,-2.6, 16.1,12.6,50.6,28.3, 13.5,24.2],
  [37744, 304.1,386.4,468.1, -5.5,-50.4,7.5, -6.2,-55,-1.6, -4.2,-63.5,-6.6, -51.9,8, 46.2,23.4,57.3,-2.2, 15,13.2,49.5,29.2, 11.7,24.4],
  [37752, 302.6,384.9,468.7, -5.6,-53,7.5, -6.2,-52.5,-2, -4.1,-60.6,-7.1, -53.3,8.7, 46.1,20,56.4,-2, 14.7,12.7,49.5,30.6, 11.1,24.6],
  [37758, 303.1,391,469.5, -5.5,-53.5,7.5, -5.3,-47.3,-2, -3.1,-50.3,-7.5, -53.1,8.4, 46.2,16.2,57.2,-3.8, 14.3,11.3,50.9,31.6, 9.1,25.6],
  [37763, 299.1,394.9,470.2, -6,-53.2,7.6, -4.7,-40,-2.1, -2,-25.8,-8.2, -51.8,7.5, 46.1,13.2,59.6,-6.6, 15.2,11.5,53.5,24.4, 9.3,27.7],
  [37768, 294.8,391.1,471, -6.9,-49.7,7.5, -4.1,-33.9,-1.6, -1.2,-18.5,-8.2, -48.8,6.1, 46.4,10.6,62.7,-9.2, 17,9.2,56.2,20.1, 10.4,27.3],
  [37773, 295.8,386.4,471.4, -7.1,-46.5,7.4, -3.7,-27.9,-1, -0.3,-13.7,-7.4, -44.2,4.5, 45.8,10.9,65.4,-9.8, 17,8,58.4,17.9, 11.9,24.4],
  [37778, 299,388.6,471.3, -7.9,-40.3,7.9, -3,-20.8,-0.2, 0.9,-7.3,-6.1, -38.2,3.3, 44.1,13.9,68,-9.2, 16.8,7,59.6,15.7, 11,20.8],
  [37783, 296.7,396.5,470.5, -9.8,-34.6,7.6, -2.2,-11,0.3, 3.5,12,-4.3, -30.9,2.6, 43.6,19.5,69.4,-6.9, 16.3,6.9,59.5,11.8, 8.3,17.6],
  [37788, 291.3,394.3,469.5, -10.9,-26.7,6.5, -1.6,1.3,0.2, 3.6,22.1,-2.5, -22,2.2, 40.9,26.8,71.3,-4.6, 15.4,7.9,60.4,9.4, 4.8,14.6],
  [37794, 293.3,383.7,468.1, -10.5,-11.9,4.4, -1.1,20.4,-0.6, 0.6,40.9,-0.5, -8,1.3, 37.3,35.3,72,-2.1, 16.2,9.2,63.4,9.4, 5.5,12.3],
  [37800, 299.9,381.9,467.3, -8.4,20.6,3.8, -0.7,41.8,-1.2, -1.2,58.2,0.1, 10.3,-0.4, 29.7,36,68.7,-0.3, 19.5,7.2,59.7,7.3, 12.3,10.9],
  [37806, 298.8,386.9,466.8, -6.6,41.6,3.7, -2.6,59.4,-0.5, -3.2,68.7,0.2, 32.6,-2.7, 26.1,25.4,64,-0.2, 19.6,5.5,58.1,2.5, 17.9,11.5],
  [37812, 290.8,388.3,465.9, -3.6,69.1,3.5, -6.4,76.7,0.1, -6.2,80.3,-0.2, 57.7,-4.9, 19.9,12.3,58.3,-2.1, 20.1,3,53.1,0.3, 21.8,14.2],
  [37816, 293.9,390.7,464.8, -4.9,82.1,2.2, -8.9,88.4,-0.2, -8.3,91,-0.5, 74.1,-6.1, 16.4,0.1,55.2,-2.5, 20.7,-2.2,49.8,0, 24.2,18.9],
  [37820, 303.3,389,463.6, -6.7,97.4,-0.1, -10.4,99.6,-1.1, -9.2,102.8,-0.8, 88.6,-6.8, 13.6,-9.3,52.4,-1.8, 21.1,-8.1,44.9,8.8, 27,21.6],
  [37824, 308.6,388.2,462.4, -7,108.4,-1.6, -10.2,108.5,-2.2, -9.1,110.2,-1.1, 100.4,-7.2, 12.1,-15.6,49.5,1.9, 22.7,-10.4,41.6,15.4, 26.5,15.7],
  [37828, 304.1,393.3,461.5, -6.2,115.9,-2.6, -8.7,113.7,-3.3, -7.8,112.1,-1.5, 109,-7.5, 10.8,-18.3,46.6,7.2, 24.3,-9.6,39.5,21.3, 23.9,5.5],
  [37834, 286.2,390.5,460.9, -2.5,120.1,-3.2, -5.4,115.3,-4.1, -4.5,107,-1.8, 116.2,-8, 8.8,-19.4,43.2,14.3, 24.5,-4.6,35.5,22.5, 18.8,-11.9],
  [37841, 272.8,381.9,460.9, 0,117.6,-3.6, -4.2,113.8,-4.8, -2.9,106,-2.1, 117.4,-8.5, 7.4,-16.3,42.8,17.9, 22.7,2.8,32.8,22.7, 13.4,-26.2],
  [37848, 277.2,383.2,461.4, -0.2,111.7,-3.6, -4.8,108.9,-5, -2.2,98.2,-2, 113,-8.6, 8,-12.6,44.2,18.1, 21.7,7.1,34.1,19.2, 11.7,-30.6],
  [37854, 299.8,387.2,462.2, -0.8,107.8,-3.1, -5.2,101.8,-4.2, -3.3,89.3,-1.5, 107.2,-8.3, 9.1,-10.4,46.8,15.5, 21.2,5.2,34.8,20.2, 12.3,-28.9],
  [37860, 336.7,388.5,463.3, -1.3,103.7,-2.2, -5.8,94,-2.8, -6,81.2,-0.9, 101.5,-7.9, 10.7,-7.4,49.2,12.6, 19.8,2.2,36,18.6, 14.5,-25.4],
  [37866, 348.6,387.3,464.2, -2.1,99.1,-2, -6.7,88.1,-1.6, -7.7,74.6,-0.4, 97.1,-7.4, 13,-4.2,50.4,11.8, 18.5,-0.6,37.3,21.7, 16,-22.8],
  [37872, 344.2,386,464.8, -1.8,97.4,-2, -7.3,85.1,-1.1, -8.2,71.7,-0.2, 94.9,-7.2, 14.4,-1.6,51.1,10.9, 18.1,-2,37.7,23.9, 16,-21.5],
  [37879, 339.5,389.5,465, -1.3,98,-2, -7.3,85.4,-1.1, -8.1,73.3,-0.1, 95.4,-7.2, 14.9,-1.7,51.1,11, 20.7,-1.7,35.4,20.4, 15.9,-20],
  [37885, 343.3,394.9,465, -1.8,99.7,-2.6, -7.3,88.1,-1.4, -7.8,76,-0.1, 98.3,-7.4, 13.6,-4.4,51.2,10.5, 22.5,-0.3,31.4,16.5, 17.2,-17.8],
  [37892, 355,394.3,465.1, -3.5,104.2,-3.1, -7,94.7,-1.9, -7.4,82.4,-0.2, 104.8,-7.6, 10.8,-9.8,51.6,8.6, 22.9,0.4,30.8,18.2, 19.9,-12.1],
  [37897, 358,391,465.3, -3.4,110.5,-3.2, -6.4,102.4,-2.3, -7,90.8,-0.3, 111.1,-7.3, 9,-12.1,51.6,8.3, 22.4,2.3,32.7,22, 22.1,-5.3],
  [37902, 353.7,387.3,465.4, -2.7,116.6,-3.4, -4.8,112.8,-2.5, -6.5,104.6,-0.3, 118.9,-6.5, 6.7,-14.9,52,7.4, 21.2,3.9,34.1,24.5, 24.3,3.8],
  [37907, 350.5,390.2,465.2, -1,124.3,-3.2, -3.2,125.6,-2.6, -5.6,124.7,-0.3, 127.7,-5.3, 5.5,-16.8,52.8,5.8, 20.6,6.1,35.3,24.7, 25.1,13.9],
  [37912, 347.6,394,464.8, 0.5,133.6,-2.7, -1.6,138.7,-2.2, -4.8,143.6,-0.2, 136.8,-4.1, 5,-18.9,53.4,4.2, 20,6.8,36.9,27.2, 23.7,23],
  [37917, 345.1,393,464.6, 1.3,142.6,-2.3, -0.1,150.6,-1.4, -4.2,160.2,0, 145.9,-2.9, 4.2,-22.5,52.7,3.6, 17.9,5.6,38.3,30.4, 18.4,27.3],
  [37921, 345.4,390,464.4, 2.2,149.5,-1.9, 1,159.2,-0.7, -3.8,171.8,0.2, 153.1,-2.1, 4.4,-24.5,51,3.8, 15.1,5.1,40.5,32.2, 14.9,29.1]
]

// Pan and tilt in radians with a fixed eye line down the 17th tee.
// The front rail moves from the bottom of the steps to the seats.
const aceLens=[
  [37694,0.03091,-0.02491,2780],
  [37705,0.03072,-0.02222,2780],
  [37720,0.02509,-0.02083,2780],
  [37732,0.01742,-0.02073,2780],
  [37740,0.01299,-0.01886,2781],
  [37746,0.01584,-0.01612,2778],
  [37754,0.02959,-0.01235,2771],
  [37762,0.05419,-0.01252,2764],
  [37773,0.10072,-0.01008,2754],
  [37783,0.1482,-0.00954,2745],
  [37795,0.19873,-0.00517,2736],
  [37806,0.23312,-0.00196,2717],
  [37820,0.27041,0.00357,2687],
  [37833,0.29677,0.00552,2677],
  [37844,0.30922,0.00734,2669],
  [37854,0.31581,0.00639,2670],
  [37864,0.32372,0.00659,2670],
  [37874,0.33073,0.00752,2670],
  [37881,0.33381,0.00695,2670],
  [37889,0.32524,0.00632,2671],
  [37904,0.28347,0.00677,2682],
  [37914,0.25497,0.00373,2692],
  [37922,0.2411,0.00258,2700]
]

// Support intervals with planted ankle X, Z and toe direction. The feet
// turn in sequence as his weight changes sides beneath the raised arms.
const aceLeft=[
  [37694,37751,-1.093,-1.147,-27.3],
  [37765,37778,-0.548,-1.253,-32.9],
  [37791,37804,0.025,-1.26,15],
  [37817,37831,0.603,-1.275,121.5],
  [37844,37892,0.741,-1.421,126.7],
  [37905,37922,0.429,-1.261,164.3]
]
const aceRight=[
  [37694,37738,-0.924,-0.97,-45.3],
  [37751,37765,-0.62,-1.019,-62.6],
  [37778,37791,0.12,-1.08,-29],
  [37804,37817,0.443,-1.445,61.4],
  [37831,37844,0.588,-1.546,126.4],
  [37859,37879,0.649,-1.62,105.7],
  [37892,37905,0.435,-1.53,121.2],
  [37919,37922,0.148,-1.268,158.2]
]

export function aceSalute(r,frame){
  const rad=Math.PI/180
  const size=.95
  const [,x,y,scale,tx,ty,tz,nx,ny,nz,hx,hy,hz,hips,bank,
    er,zr,br,fr,el,zl,bl,fl,sweep,tilt]=interpolate(frame,aceMotion)
  const [,pan,pitch,focal]=interpolate(frame,aceLens)
  const base=Q(pitch,0,0)
  const angle=(x,y,z)=>base.clone().multiply(Q(x*rad,y*rad,z*rad))
  const p={
    yaw:Math.PI+pan,pitch,focal,scale:V(size,size,size),
    hipQ:Q(0,0,bank*rad).multiply(Q(0,hips*rad,0)),
    torsoQ:angle(tx,ty,tz),neckQ:angle(nx,ny,nz),headQ:angle(hx,hy,hz),
    pelvis:V(0,.929,0),bends:[0,0,0,0],reach:0,stance:.14,heel:0,back:0,follow:0,release:0
  }
  // The shout peaks as the replay dissolves. A short blink interrupts
  // his turn, then the mouth reopens on the second acknowledgement.
  p.blink=smooth(37711,37713,frame)*(1-smooth(37715,37717,frame))
  p.jawOpen=1-.62*smooth(37705,37712,frame)-.38*smooth(37720,37734,frame)
    +.24*smooth(37778,37786,frame)*(1-smooth(37807,37825,frame))
  p.smile=.24+.36*(1-smooth(37708,37732,frame))+.32*smooth(37777,37788,frame)
  // The eyes pick up each section of the gallery before the chin turns.
  p.gazePitch=.135-.068*smooth(37796,37810,frame)
  p.gazeYaw=-.11*(1-smooth(37718,37741,frame))
    +.21*smooth(37751,37757,frame)*(1-smooth(37763,37769,frame))
    +.17*smooth(37770,37778,frame)*(1-smooth(37792,37807,frame))
  // Place the pelvis along the tracked ray. The eye height follows the
  // terrain under the actor without disturbing the framing or the gait.
  const ray=V((x-320)/focal,(180-y)/focal,-1).applyQuaternion(base)
    .applyAxisAngle(up,p.yaw).multiplyScalar(size*focal/scale)
  p.eye=V(-.98,0,-6.65)
  p.origin=p.eye.clone().add(ray)
  p.origin.y=r.course.height(p.origin.x,p.origin.z)
  p.eye.y=p.origin.y+p.pelvis.y*size-ray.y
  p.step=(sign,ankle,q)=>{
    const steps=sign>0?aceLeft:aceRight
    const i=steps.findLastIndex(row=>row[0]<=frame)
    const a=steps[Math.max(0,i)]
    const b=steps[i+1]??a
    const u=a===b?0:smooth(a[1],b[0],frame)
    const lift=Math.sin(u*Math.PI)**2
    const x=a[2]+(b[2]-a[2])*u,z=a[3]+(b[3]-a[3])*u
    ankle.set(x,r.course.height(x,z),z).sub(p.origin).divideScalar(size).applyAxisAngle(up,-p.yaw)
    ankle.y+=.078+.08*lift
    const toe=rad*(a[4]+(b[4]-a[4])*u)-pan
    q.copy(Q((.45-.88*u)*lift,toe,0))
    // Rotate the knee guide about the descending hip-to-ankle axis.
    p.bends[sign>0?2:3]=-.62*rad*hips-.38*toe
  }

  // Each arm uses two unit directions in chest space. Reconstruct the
  // palm and elbow plane from the same lengths as the two-bone solver.
  const shrug=smooth(37694,37703,frame)
  function rise(sign){
    return V(-.01*sign,.05,.005).multiplyScalar(shrug).applyQuaternion(p.torsoQ)
  }
  p.shoulder=(sign,joint)=>joint.add(rise(sign))
  function arm(sign,lift,reach,bend,turn){
    function direction(e,a){
      const h=Math.cos(e*rad)
      return V(sign*h*Math.cos(a*rad),Math.sin(e*rad),h*Math.sin(a*rad))
    }
    const upper=direction(lift,reach)
    const lower=direction(bend,turn)
    const palm=V(.197251*sign,.481484,.015672)
      .addScaledVector(upper,.291/.861).addScaledVector(lower,.303/.861)
      .applyQuaternion(p.torsoQ).add(p.pelvis).add(rise(sign))
    return {palm,upper:upper.applyQuaternion(p.torsoQ),lower}
  }
  const right=arm(-1,er,zr,br,fr),left=arm(1,el,zl,bl,fl)
  p.palm=(sign,hand)=>hand.copy(sign>0?left.palm:right.palm)
  p.pole=(sign,pole)=>pole.copy(sign>0?left.upper:right.upper)
  const a=sweep*rad,b=tilt*rad
  p.shaft=V(-Math.sin(a)*Math.cos(b),Math.cos(a)*Math.cos(b),Math.sin(b)).applyQuaternion(base)
  p.shaftLength=.91
  p.grip=left.palm.clone().addScaledVector(p.shaft,-.78)
  p.clubQ=new Quaternion().setFromUnitVectors(up,p.shaft).multiply(Q(0,ty*rad,0))
  p.relaxed=true
  p.relaxAmount=.54+.46*smooth(37695,37700,frame)
  p.hand=(sign,q)=>{
    if(sign<0)q.copy(p.torsoQ).multiply(new Quaternion().setFromUnitVectors(V(0,0,1),right.lower))
      .multiply(Q(0,0,-.31-.71*(1-smooth(37696,37702,frame))))
  }
  return p
}

export function aceCamera(camera,r,frame){
  const p=aceSalute(r,frame)
  camera.position.copy(p.eye)
  camera.fov=2*Math.atan(180/p.focal)*180/Math.PI
  camera.rotation.set(p.pitch,p.yaw,0,'YXZ')
}
