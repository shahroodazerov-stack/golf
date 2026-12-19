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
  p.relaxAmount=.28+.65*shrug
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
  p.shaft.set(-.065-.212*shrug,.994-.705*shrug,.052+.84*shrug).normalize()
  // He carries the wedge just below the head. Offset its origin
  // along the shaft so the glove stays fixed on the steel.
  // The polished back of the wedge turns toward the lens as he shrugs.
  p.leftGripRoll=-2.05*shrug
  p.clubRoll=shrug*(2.62+.12*smooth(78,103,age))
  p.shaftLength=.838
  p.grip.addScaledVector(p.shaft,-.591)
  p.palm=(sign,hand)=>hand.copy(sign>0?left:right)
  p.pole=(sign,pole)=>pole.lerp(sign>0?V(.171,-.654,-.472):V(-.026,-.667,-.322),shrug)
  p.hand=(sign,q)=>{if(sign<0)q.copy(Q(1.43-1.63*shrug,-.26-.36*shrug,-.19+2.92*shrug))}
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

// Both arms stay above shoulder level throughout the tracking shot.
// The first acknowledgement is over his right shoulder. The second
// takes his whole body around to face the people behind the tee.
export function aceSalute(r,frame){
  const p=swingPose(-1,r.club,r.type,r.power,0)
  const turn=smooth(37709,37741,frame)*(1-smooth(37757,37797,frame))
  const right=smooth(37780,37837,frame)
  const spin=smooth(37880,37926,frame)
  const raised=smooth(37694,37709,frame)
  const relax=smooth(37894,37927,frame)
  const sway=Math.sin((frame-37706)*.061)
  const step=Math.sin((frame-37758)*.204)*smooth(37753,37776,frame)*(1-smooth(37842,37865,frame))
  // The shout peaks as the replay dissolves. A short blink interrupts
  // his turn, then the mouth reopens on the second acknowledgement.
  p.blink=smooth(37711,37713,frame)*(1-smooth(37715,37717,frame))
  p.jawOpen=1-.62*smooth(37705,37712,frame)-.38*smooth(37720,37734,frame)
    +.24*smooth(37778,37786,frame)*(1-smooth(37807,37825,frame))
  p.smile=.24+.36*(1-smooth(37708,37732,frame))+.32*smooth(37777,37788,frame)
  const heading=-.6*turn+1.72*right+1.38*spin
  p.scale=V(.98,.943,.93)
  p.origin=V(-.86+2.4*smooth(37737,37844,frame)-.68*spin,0,.033+.59*right)
  p.origin.y=r.course.height(p.origin.x,p.origin.z)
  p.yaw=Math.PI+heading
  p.pelvis.set(.017*step,.984-.021*step*step,.007*sway)
  p.hipQ.copy(Q(.018,.053*sway,0))
  p.torsoQ.copy(Q(-.033+.019*sway,-.067*turn+.036*sway,.017*step-.013*sway))
  p.neckQ.copy(Q(.004,-.29*turn+.09*spin,0))
  p.headQ.copy(Q(.032+.074*sway,-.25-.48*turn+1.25*smooth(37763,37803,frame)-.96*right+.29*spin,.058*sway))
  p.follow=p.back=p.heel=p.release=0
  p.stance=.143
  p.step=(sign,ankle)=>{ankle.z+=sign*.204*step}
  const lift=1.81+.226*raised-.082*relax
  const spread=.693+.063*relax+.038*sway
  const rightHand=V(-spread,lift+.032*sway,.092-.087*step)
  const leftHand=V(spread,lift-.017*sway,.118+.032*step)
  p.shaft.set(-.31-.094*sway,.943,-.16+.053*sway).normalize()
  p.shaftLength=.91
  p.grip.copy(leftHand).addScaledVector(p.shaft,-.78)
  p.palm=(sign,hand)=>hand.copy(sign>0?leftHand:rightHand)
  p.pole=(sign,pole)=>pole.set(.66*sign,-.48,-.32)
  p.relaxed=true
  p.hand=(sign,q)=>{if(sign<0)q.copy(Q(.14,.13,-.57))}
  return p
}

export function aceCamera(camera,r,frame){
  const actor=aceSalute(r,frame)
  const pan=smooth(37702,37762,frame),sweep=smooth(37833,37887,frame)
  const center=356-75*pan+77*sweep
  const focus=actor.origin.clone().add(V(0,1.335,0))
  const eye=camera.position.set(-.98,1.364,-6.65)
  const lens=eye.distanceTo(focus)*415
  camera.fov=2*Math.atan(180/lens)*180/Math.PI
  camera.lookAt(focus)
  camera.rotation.y+=Math.atan((center-320)/lens)
}
