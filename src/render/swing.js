import { Euler,Matrix4,Quaternion,Vector3 } from 'three'
import { clamp, smooth, RADIUS, puttSpeed, launch } from '../game/physics.js'
import { chipClub, chipImpact, chipBody, shortChip } from './chip.js'
import { fullTake, wedgeBody, wedgeClub } from './wedge.js'
import { woodBody, woodClub, woodStrike, driverOffset } from './wood.js'
import { lobFull, lobHigh, lobShort, lobPitch, fullBody, pitchBody, sandLow, sandHigh } from './lob.js'
import { ironBody, ironClub, pwClub, nineClub, nineCarry } from './iron-motion.js'
import { CONTACT } from '../game/round.js'

const rad=Math.PI/180
const vector=(...args)=>new Vector3(...args)
const rotation=(x,y,z)=>new Quaternion().setFromEuler(new Euler(x*rad,y*rad,z*rad,'XYZ'))

export function interpolate(f,keys) {
  const i=Math.max(1,keys.findIndex(k=>k[0]>=clamp(f,keys[0][0],keys.at(-1)[0])))
  const a=keys[Math.max(i-2,0)], b=keys[i-1], c=keys[i], d=keys[Math.min(i+1,keys.length-1)]
  const dt=c[0]-b[0],t=clamp((f-b[0])/dt)
  return b.map((v,j)=>{
    const m0=dt*(c[j]-a[j])/(c[0]-a[0]),m1=dt*(d[j]-v)/(d[0]-b[0])
    return v+(c[j]-v)*t*t*(3-2*t)+t*(1-t)*((1-t)*m0-t*m1)
  })
}

// Blend pose channels, leaving the frame column alone.
function mix(a,b,w){
  for(let i=1;i<a.length;i++)a[i]+=(b[i]-a[i])*w
}

// Around contact use an arc, with a non-zero angular velocity through
// the strike. Match the shaft direction and hand path to the measured
// swing on either side. All speed components are metres per frame.
const lobLength=.744
const [,chipX,chipY,chipZ]=chipImpact
const lobHand=vector(chipX,chipY-RADIUS,chipZ-.558)
function strikeArc(f,grip,shaft,hand,height,reach,type){
  const sand=type==='Splash',pitch=type==='Pitch'
  const extent=sand?.86:.84
  if(Math.abs(f)>=extent)return
  const strike=hand.clone().negate().normalize()
  const tangent=vector(1,0,0).projectOnPlane(strike).normalize()
  const drive=sand?.114:pitch?.186:.216
  const speed=sand?.59:pitch?22.8/30:30.5/30
  const rate=(speed-drive)/(lobLength*tangent.x)
  const angle=f*(rate-(sand?.027:.035)*f)
  const arc=strike.multiplyScalar(Math.cos(angle)).addScaledVector(tangent,Math.sin(angle))
  const weight=1-smooth(sand?.074:.054,extent,Math.abs(f))
  const along=lobLength*rate
  hand.x+=drive*f
  hand.y+=height+((sand?-.024:-.012)-along*tangent.y)*f+(sand?.19:pitch?.558:.082)*f*f
  hand.z+=reach+((sand?-.013:-.012)-along*tangent.z)*f
  grip.lerp(hand,weight)
  shaft.lerp(arc,weight).normalize()
}

// The two bunker shots have very different wrist sets, though they
// share the same difficult lie. Keep the upper hand quiet at address
// and lower the handle after the shorter stroke.
function splashPose(t,height,power){
  const rise=smooth(.055,.291335,height)
  const reach=.634+.328*rise
  const strong=smooth(.68,.81,power)
  const tempo=strokeTempo(12,'Splash',power)
  const f=t*(1+(tempo-1)*smooth(-18,-4,t)*(1-smooth(3,22,t)))
  const keys=interpolate(f,sandLow)
  if(f<10.5){
    const high=interpolate(f,sandHigh)
    const weight=strong*(1-smooth(6,10.5,f))
    for(let i=1;i<keys.length;i++)keys[i]+=(high[i]-keys[i])*weight
  }
  const [,gx,gy,gz,sx,sy,sz,twist]=keys
  const grip=vector(gx,gy,gz)
  const shaft=vector(sx,sy,sz).normalize()
  // Change the swing plane when the ball is closer to shoe height.
  // Keep the head's clearance above the sand through the takeaway.
  const delivery=rotation(-36*rise,0,1.2)
  const plane=1-smooth(.64,5.4,Math.abs(f))
  const hand=lobHand.clone().applyQuaternion(delivery)
  const offset=hand.clone().sub(lobHand.clone().applyQuaternion(rotation(-36,0,1.2)))
  const low=1-smooth(.8,4.8,Math.abs(f))
  grip.y+=(height-.291335+offset.y)*(f<0?1:low)
  grip.z+=(reach-.962+offset.z)*(f<0?1:low)
  const adjust=f<0?.67+.33*(plane+smooth(-4.5,-9,f)):plane
  shaft.applyAxisAngle(vector(1,0,0),36*rad*adjust*(1-rise))
  grip.y+=.048*(1-rise)*(1-smooth(-9,-5,f))
  strikeArc(f,grip,shaft,hand,height,reach,'Splash')
  grip.z+=.048*smooth(10,20,f)*(1-smooth(39,57,f))
  const lower=(1-strong)*smooth(50,83,f)
  grip.lerp(vector(.418,.821,-.124),lower)
  shaft.lerp(vector(-.91,-.361,.19),lower).normalize()
  grip.y/=.906
  shaft.y/=.906
  const shaftLength=lobLength*shaft.length()
  shaft.normalize()
  const set=smooth(-13,-3.8,f)*(1-smooth(-3.5,.17,f))
  const rotate=smooth(-2.92,6.2,f)
  const follow=smooth(0,8,f)
  const release=smooth(1,15,f)
  const chest=3-(38+19*strong)*set+104*rotate-17*lower
  const pelvis=vector(.162*rotate-.041*set,.852+.064*follow+.022*lower,-.087-.032*set)
  const hipQ=rotation(7,4-18*set+59*rotate,0)
  const torsoQ=rotation(35-19*follow-9*lower,chest,-5*set+7*follow-6*lower)
  const headQ=rotation(51-32*release-11*lower,91*release-6*set,3*follow)
  const neckQ=torsoQ.clone().slerp(headQ,.51)
  return {pelvis,hipQ,torsoQ,headQ,neckQ,grip,shaft,shaftLength,reach,stance:.283,
    heel:.14*follow,release:lower,follow,back:set,chest,relaxed:lower>.6,
    delivery,deliveryType:'Splash',grasp:1-smooth(25,44,f),
    clubQ:new Quaternion().setFromUnitVectors(vector(0,0,1),shaft)
      .multiply(rotation(90,twist-47*lower,0)),
    step(sign,ankle,q){
      ankle.z-=sign*.097
      q.multiply(rotation(0,sign*9,0))
    }}
}

// The fingers let go first. Pause over the blade before dropping
// the forearm away towards the right pocket.
function ironRelease(t){
  return .23*smooth(100.8,106.6,t)+.77*smooth(109.25,120.75,t)
}

// Keep both palm targets on their original path while the handle
// slides down through them. Roll the toe away from the left thigh
// just as the glove catches the steel below the ferrule.
function ironSlide(t,shaft,length,sand=false){
  const travel=sand?smooth(88.6,102.5,t):smooth(90.5,104.5,t)
  const catchHead=smooth(102,111,t)
  const slip=(length-.112)*travel+.062*catchHead
  const scale=Math.hypot(shaft.x,.906*shaft.y,shaft.z)
  return {carryByShaft:smooth(73,81,t),gripOffset:-slip/scale,clubRoll:1.78*smooth(102,120,t),
    uncurl:smooth(96,101,t)*(1-smooth(103,107,t)),
    leftRelaxAmount:.24*smooth(80,89,t)*(1-smooth(99,105,t))}
}

// The sand wedge sets the wrists earlier than the woods. Return the
// club to vertical before letting the right arm fall away from the grip.
function wedgePose(t,height,raised,amount){
  const [,x,y,z,hip,pitch,chest,roll,nod,turn,...bends]=interpolate(t,wedgeBody)
  const row=interpolate(t,wedgeClub)
  if(raised){
    const blend=amount*(1-smooth(-2.2,-.86,t))
    for(let i=1;i<row.length;i++)row[i]+=blend*(raised[i-1]-row[i])
  }
  const [,gx,gy,gz,sx,sy,sz,twist]=row
  const reach=.493
  const grip=vector(gx,gy,gz)
  const shaft=vector(sx,sy,sz).normalize()
  const target=vector(0,RADIUS/.906,reach)
  const shaftLength=vector(.028,.806,.261).distanceTo(target)
  // Leave room for the rounded leading edge at address and the
  // trailing edge as the player carries the wedge past his hip.
  const rest=1-smooth(-20.25,-18.25,t)
  grip.x-=.009*rest
  grip.y+=.004*rest+.012*smooth(108,116,t)*(1-smooth(136,148,t))
  if(Math.abs(t)<.5){
    const weight=1-smooth(.045,.5,Math.abs(t))
    const centre=vector(.062,.804,.261)
    const strike=target.clone().sub(centre)
    strike.y*=.906
    const length=strike.length()
    strike.normalize()
    const tangent=vector(1,0,0).projectOnPlane(strike).normalize()
    const rate=1.18,angle=t*(rate-.072*t)
    const arc=strike.multiplyScalar(Math.cos(angle)).addScaledVector(tangent,Math.sin(angle))
    centre.x+=.212*t
    centre.y+=t*(-tangent.y*length*rate-.008+.15*t)/.906
    centre.z+=t*(-tangent.z*length*rate-.012)
    arc.y/=.906
    grip.lerp(centre,weight)
    shaft.lerp(arc.normalize(),weight).normalize()
  }
  // Measure roll from +Z. A rotation from straight up is ambiguous
  // when the golfer lets the club hang vertically at his side.
  const clubQ=new Quaternion().setFromUnitVectors(vector(0,0,1),shaft)
    .multiply(rotation(90,twist,0))
  grip.y+=(height-RADIUS)/.906*(1-smooth(.82,1.25,gy))
  const torsoQ=rotation(pitch,chest,roll)
  const headQ=rotation(nod,turn,0)
  const release=ironRelease(t)
  const outward=smooth(115.75,128.75,t)*(1-smooth(128.75,144.75,t))
  return {pelvis:vector(x,y,z),hipQ:rotation(7,hip,0),torsoQ,headQ,
    neckQ:torsoQ.clone().slerp(headQ,.51),bends,grip,shaft,clubQ,shaftLength,reach,
    hinge:hinge(t,true)*rad,stance:.245,heel:smooth(.75,11.75,t),chest,release,grasp:1-smooth(54,75,t),
    back:smooth(-.25,-8.25,t)*smooth(-20.25,-12.25,t),
    follow:smooth(-.25,10.75,t),relaxed:release>.65,
    ...ironSlide(t,shaft,.75,true),
    palm(sign,point,axis=shaft){
      point.addScaledVector(axis,-this.gripOffset*(sign>0?1:1-release))
      if(sign>0)return
      point.x+=.219*(1-smooth(119.75,132.75,t))*release
      point.z+=(.104*outward-.064*(1-smooth(118.75,127.75,t)))*release
    },
    hand(sign,q){
      if(sign<0&&release)q.slerp(rotation(86,-17,-10-15*outward),release)
    }}
}

// A chip uses a short stance and a quiet lower body. The filmed strokes
// have different takeaways but share the same checking follow-through.
function chipPose(t,height,power,speed,through){
  const reach=.558
  const drive=clamp((power-.28)/.69)
  const club=interpolate(t,chipClub)
  const body=interpolate(t,chipBody)
  // Keep the lower finish on a three-yard chip while the ball rolls.
  // Both strokes start to gather the shaft at the same time.
  if(drive<1&&t<55){
    mix(club,interpolate(t,shortChip),(1-drive)*(1-smooth(30,55,t)))
    mix(body,chipBody[0],.52*(1-drive)*smooth(-.2,-3.5,t))
  }
  // A feathered shot needs less travel and less speed through impact.
  // Keep the same address even if the player changes power at release.
  const transfer=.72+.63*smooth(2.55,5.4,speed)
  const amplitude=clamp(transfer*speed/(8.23+4.61*drive))
  const pickup=smooth(.76,2.9,t)*through
  const soft=(1-amplitude)*(1-smooth(3,24,t))*(1-pickup)*(1-smooth(.08,.24,power)*(1-smooth(-2,-.27,t)))
  if(soft){
    const set=smooth(-12,0,t)
    const neutral=chipClub[0].slice()
    mix(neutral,chipImpact,set)
    mix(club,neutral,soft)
    mix(body,chipBody[0],soft*.67)
  }
  const [,gx,gy,gz,sweep,tilt,roll]=club
  const [,x,y,z,hip,pitch,chest,bank,nod,turn,el,er,kl,kr,neck]=body
  // Compensate for the vertical scale of the rig so the actual club
  // length stays fixed, including when it turns horizontal at the top.
  const a=sweep*rad,b=tilt*rad
  const shaft=vector(Math.sin(a)*Math.cos(b),-Math.cos(a)*Math.cos(b)/.906,Math.sin(b))
  const shaftLength=lobLength*shaft.length()
  shaft.normalize()
  const grip=vector(gx,(gy+height-RADIUS)/.906,gz)
  // Interpolate height at the sole near the turf. This puts the low
  // point at contact without stopping the horizontal part of the arc.
  const lift=(.024+.066*drive)*(1-soft)*t*t
  const gap=height/.906-grip.y-shaft.y*shaftLength
  grip.y+=Math.max(gap,(gap+lift/.906)*(1-smooth(.25,.9,Math.abs(t))))
  const torsoQ=rotation(pitch,chest,bank)
  const headQ=rotation(nod,turn,0)
  const neckQ=rotation(neck,0,0).multiply(torsoQ.clone().slerp(headQ,.51))
  // As the club comes upright the shaft slides down through both hands.
  // Let the right arm swing clear of the belt before it falls to the side.
  const slide=(.13*smooth(63,73,t)+.44*smooth(66,81,t)+.09*smooth(87,100,t))*shaftLength/lobLength
  const loose=smooth(60,68,t)*(1-smooth(79,86,t))
  const release=smooth(86,100,t)
  grip.addScaledVector(shaft,-slide)
  return {pelvis:vector(x,y,z),hipQ:rotation(17-11*smooth(25,88,t),hip,0),torsoQ,headQ,neckQ,
    bends:[el,er,kl,kr],grip,shaft,shaftLength,reach,stance:.158,chest,release,
    grasp:1-smooth(29,54,t),carryByShaft:smooth(58,63,t),leftRelaxAmount:.23*loose,relaxAmount:.18*loose+release,
    heel:.048*smooth(.1,11,t)+.055*smooth(69,95,t)+.41*smooth(90,107,t),
    back:smooth(-17,-5,t)*(1-smooth(-5,0,t))*(.54+.46*drive)*(1-soft),
    follow:smooth(0,8,t)*(1-soft),relaxed:release>.65,
    get clubQ(){
      return new Quaternion().setFromUnitVectors(vector(0,0,1),this.shaft)
        .multiply(rotation(90,180+sweep+roll,0))
    },
    palm(sign,point){
      point.addScaledVector(shaft,slide*(sign>0?1:1-release))
      if(sign<0){
        point.x+=.111*Math.sin(Math.PI*release)+.025*release
        point.y-=.032*release
        point.z+=.046*release
      }else point.z-=.014*release
    },
    hand(sign,q){
      if(sign<0&&release)q.slerp(rotation(88,-14,-7),release)
    }}
}

function woodPose(t,power,height,driver=false){
  // Keep the address and strike at the same instants for every power.
  // A shorter shot slows the transition at the top and the club at impact.
  const tempo=strokeTempo(driver?0:1,'Full',power)
  const f=t*(1+(tempo-1)*smooth(-25.125,-8,t)*(1-smooth(10,60,t)))
  const frame=CONTACT+f
  const [,x,y,z,hx,hy,hz,tx,ty,tz,nx,ny,nz,ax,ay,az,el,er,kl,kr,pl,pr,ll,lr]=interpolate(frame,woodBody)
  const [,gx,gy,gz,sweep,tilt,twist]=interpolate(frame,woodClub)
  const orient=(x,y,z)=>new Quaternion().setFromEuler(new Euler(x*rad,y*rad,z*rad,'YXZ'))
  const hipQ=orient(hx,hy,hz),torsoQ=orient(tx,ty,tz)
  const neckQ=orient(nx,ny,nz),headQ=orient(ax,ay,az)
  const reach=driver?.955:.94,scale=.906
  let [,cx,cy,cz,,,face]=woodStrike
  if(driver){
    const [dx,dy]=driverOffset(height>.039,RADIUS)
    cx=.079+dx
    cy=.79+(height-RADIUS-.033+dy)/scale
    cz=.307
  }
  const length=Math.hypot(cx,cy*scale-height,reach-cz)
  const a=sweep*rad,b=tilt*rad
  const grip=vector(gx,gy,gz)
  const shaft=vector(Math.sin(a)*Math.cos(b),-Math.cos(a)*Math.cos(b),Math.sin(b))
  let roll=twist*rad
  // At address and impact, square the face to the line of play.
  // The fairway version has the same hands but a lower ball.
  const square=d=>Math.atan2(-d.x*d.z,-d.y)
  if(f<-20){
    const weight=1-smooth(-25.125,-20,f)
    const [,x,y,z,,,face]=woodClub[0]
    // Rest the longer club behind the ball before the takeaway.
    const teed=height>.039
    const rest=height+(driver?(teed?.031:.004):(teed?0:.002))
    const addressZ=driver?.277:z
    const addressY=(rest+Math.sqrt(length*length-x*x-(reach-addressZ)**2))/scale
    grip.x-=(driver?.009:teed?.0018:.005)*weight
    grip.y+=(addressY-y)*weight
    grip.z+=(addressZ-z)*weight
    const direction=vector(-x,rest/scale-addressY,reach-addressZ).normalize()
    shaft.lerp(direction,weight).normalize()
    roll+=(square(direction)-face*rad)*weight
  }
  if(driver)grip.y+=.018*smooth(-25.125,-22.5,f)*(1-smooth(-22.5,-19,f))
  if(Math.abs(f)<1){
    // Resolve the interval around contact in metres. The club is
    // accelerated along its tangent while the hands lead the face.
    const weight=1-smooth(.45,1,Math.abs(f))
    const strike=vector(-cx,height-cy*scale,reach-cz).divideScalar(length)
    const tangent=vector(1,0,0).addScaledVector(strike,-strike.x).normalize()
    const rate=driver?1.605:1.45
    const angle=f*(rate-.19*f-.14*f*f)
    const arc=strike.clone().multiplyScalar(Math.cos(angle)).addScaledVector(tangent,Math.sin(angle))
    const attack=driver&&height>.039?.078:0
    const hand=vector(cx+f*(.235-.025*f),
      cy+f*(attack-length*rate*tangent.y+f*(.136-.06*f))/scale,
      cz+f*(-.047-length*rate*tangent.z+.059*f*f))
    arc.y/=scale
    strike.y/=scale
    grip.lerp(hand,weight)
    shaft.lerp(arc.normalize(),weight).normalize()
    roll+=(square(strike.normalize())-face*rad)*weight
  }
  // Compensate for the vertical scale of the rig at every orientation.
  const shaftLength=length/Math.hypot(shaft.x,shaft.y*scale,shaft.z)
  // Relax both hands, let the club slide into the left palm and clear
  // the belt with the right. Keep the head above an uphill fairway lie.
  const slide=.125*smooth(146,161,f)
  const loose=smooth(141,149,f)*(1-smooth(160,167,f))
  const release=smooth(150,174,f)
  grip.y+=.043*(1-smooth(.021,.054,height))*smooth(147,155,f)
  return {pelvis:vector(x,y,z),hipQ,torsoQ,neckQ,headQ,reach,grip,shaft,shaftLength,
    stance:.305,bends:[el,er,kl,kr],heel:.58*smooth(-4,0,f)+.42*smooth(0,10,f),
    follow:smooth(0,11,f),back:smooth(0,-9,f)*smooth(-25,-14,f),chest:ty,
    release,relaxed:release>.65,
    // Keep the hands paired until the golfer starts to lower the club.
    grasp:1-smooth(86,120,f),
    leftRelaxAmount:.26*loose,relaxAmount:release+.21*loose*(1-release),
    palm(sign,point,axis=shaft){
      point.addScaledVector(axis,slide*(sign>0?1:1-release))
      if(sign<0){
        const pass=Math.sin(Math.PI*release)
        point.x+=.153*pass+.046*release
        point.z+=.092*pass+.055*release
      }
    },
    shoulder(sign,point){
      const offset=sign>0?vector(0,ll,pl):vector(0,lr,pr)
      point.add(offset.applyQuaternion(this.torsoQ))
    },
    get clubQ(){
      // Inspection and carry poses can pivot the same club independently.
      const {x,y,z}=this.shaft
      const turn=Math.atan2(x,-y),bank=Math.atan2(z,Math.hypot(x,y))
      return new Quaternion().setFromEuler(new Euler(Math.PI-bank,roll,turn,'ZXY'))
    },
    hand(sign,q){
      if(sign<0&&release)q.slerp(rotation(88,-14,-7),release)
    }}
}

export function woodAddress(frame,club,power,height){
  const p=swingPose(-1,club,'Full',power,height)
  if(club.index!==1)return p
  const check=smooth(301,309,frame)*(1-smooth(314,324,frame))
  p.headQ.premultiply(rotation(-7*check,29*check,0))
  p.neckQ.premultiply(rotation(-4*check,9*check,0))
  p.gazeYaw=.13*check
  p.gazePitch=.08*check
  return p
}

// Grip-to-ball span, player distance from the ball, horizontal grip
// offset at impact and target head speed at full power. The nine-iron
// track gives the hinge and release. The long iron on three starts its
// takeaway earlier than the shorter irons on two, five, eight and 17.
const ironSet=[
  [.794,.644,.374,42.6],[.785,.632,.359,41.8],[.776,.619,.344,41.1],
  [.767,.606,.327,40.2],[.758,.598,.319,39.4],[.750,.597,.321,38.5],
  [.7413,.61,.338,37.6],[.736,.572,.306,36.8],[.731,.543,.277,35.7]
]

// Let the wrists turn the narrow blade edge into view on the way
// up and open it again as the shaft crosses the right shoulder.
const nineRoll=[
  [-16.5,180],[-16,173],[-15.5,164],[-15,155],[-14.5,137],
  [-13.5,94],[-12.5,43],[-11.5,-14],[-10.5,-68],[-9.5,-101],
  [-8.5,-151],[-7.5,-185],[-6.5,-185],[-5.5,-181],[-4.5,-143],
  [-3.5,-52],[-2.5,61],[-2,118],[-1.5,144],[-1,152],[-.5,160.04],[0,180]
]

// On the shorter wedge the back of the blade has turned edge-on
// before the glove passes the right knee.
const wedgeRoll=[
  [-9.5,0],[-8.5,2],[-7.5,9],[-6.5,23],[-5.5,34],[-4.5,60],
  [-3.5,99],[-3,113],[-2.5,119],[-2,104],[-1.5,70],[-1,29],[-.5,5],[-.18,0],[0,0]
]

// Backswing roll in degrees around the grip-to-blade line. The hands
// and head turn together. Fade out before the fitted delivery begins.
const hingeKeys=[
  [-17,0,0],[-16.5,0,0],[-15,14,10],[-13,54,41],[-11,105,82],[-9,155,116],
  [-7,187,141],[-5,179,134],[-3.5,163,113],[-2.5,121,37],[-1.75,72,37],[-1.4,40,32],[-.9,8,9],[-.6,0,0],
  [-.4,0,0]
]
function hinge(f,wedge){
  if(f>=-.6||f<=-16.5)return 0
  return interpolate(f,hingeKeys)[wedge?2:1]*(1-smooth(-1.05,-.6,f))
}
function ironStroke(t,index,height,power,firstBounce){
  const [length,reach,offset,speed]=ironSet[index-2]
  const scale=.906
  const tempo=strokeTempo(index,'Full',power)
  const long=clamp((5-index)/3)
  const clock=t*(1-.194*long*smooth(0,-9,t))*(1+(tempo-1)*smooth(-24,-6,t)*(1-smooth(23,57,t)))
  const u=clamp(clock+16.5)
  // From the grass the shorter wedge starts with the palms further
  // out, hinges later, then comes down off the shoulder earlier.
  const pitching=index===9&&height<=.039
  let f=clock-u*(1-u)**2 // Start at rest without shifting the next measured key.
  // The shorter flights come off the shoulder sooner. A second
  // less in the air advances the catch by about six frames. Bound
  // this shift on partial swings and leave the one-hand carry alone.
  const phase=index===8?0:firstBounce?clamp(.2*(210-firstBounce*30),-4,11):pitching?10.4:0
  f+=phase*smooth(27,65,f)*(1-smooth(103,147,f))
  const [,gx,gy,gz,sx,sy,sz]=interpolate(f,pitching?pwClub:index===8?nineClub:ironClub)
  const grip=vector(gx,gy,gz+reach-.748)
  const shaft=vector(sx,sy,sz).normalize()
  const target=vector(0,height,reach)
  const strike=vector(-.0786,-Math.sqrt(length*length-offset*offset-.0786**2),offset)
  const hands=target.clone().sub(strike)
  const strikeWeight=1-smooth(.5,4,Math.abs(f))
  grip.z+=(.3378-offset)*strikeWeight
  grip.y+=(hands.y/scale-.7831)*strikeWeight
  if(f<-14.5){
    const weight=1-smooth(-16.5,-14.5,f)
    const depth=offset+(pitching?-.003:.02)
    const position=vector(.0251,(height+.004+Math.sqrt(length*length-depth*depth-.039**2))/scale,reach-depth)
    const direction=vector(-.039,-Math.sqrt(length*length-depth*depth-.039**2)/scale,depth)
    grip.addScaledVector(position.sub(vector(.0251,.7824,.39+reach-.748)),weight)
    shaft.addScaledVector(direction.normalize().sub(vector(-.03,-.899,.435).normalize()),weight).normalize()
  }
  if(Math.abs(f)<.5){
    // Sweep a circle about the moving hands. The face has a small
    // downward velocity at the ball and then starts climbing again.
    const weight=1-smooth(.035,.5,Math.abs(f))
    strike.normalize()
    const tangent=vector(1,0,0).projectOnPlane(strike).normalize()
    const rate=(speed/30-.22)/(length*tangent.x)
    const angle=f*(rate-.085*f)
    const arc=strike.multiplyScalar(Math.cos(angle)).addScaledVector(tangent,Math.sin(angle))
    const velocity=vector(.22,-.008-length*rate*tangent.y,-.016-length*rate*tangent.z)
    hands.addScaledVector(velocity,f)
    hands.y+=f*f*.22
    hands.y/=scale
    arc.y/=scale
    grip.lerp(hands,weight)
    shaft.lerp(arc.normalize(),weight).normalize()
  }
  // Fold the wrists in to clear the neck at the top of the follow-through.
  grip.x+=.067*smooth(-14,-10.5,f)*(1-smooth(-10,-7.5,f))
    +.063*smooth(-5,-3.1,f)*(1-smooth(-2.9,-1.1,f))
    -.109*smooth(1.35,3.2,f)*(1-smooth(4.75,6.45,f))
  grip.x-=.145*smooth(5.75,9.75,f)*(1-smooth(14,24,f))
  grip.y+=.036*smooth(2.75,6.5,f)*(1-smooth(6.5,10,f))
  const early=index===8
  // Most of the approaches unwind with both hands still on the grip.
  // Reuse the two-handed lowering motion measured on the sand wedge,
  // with room for a longer shaft as it passes the left hip.
  const carry=early?0:smooth(31,47,f)
  const body=interpolate(f,ironBody)
  const finish=interpolate(f,wedgeBody)
  const club=interpolate(f,wedgeClub)
  let slide=0,rollHead=0
  const oneHand=early?smooth(14,26,f):0
  if(oneHand){
    const [,x,y,z,dx,dy,dz,slip,degrees]=interpolate(f,nineCarry)
    rollHead=degrees*rad
    shaft.lerp(vector(dx,dy,dz),oneHand).normalize()
    slide=clamp(slip,0,.66)/Math.hypot(shaft.x,shaft.y*scale,shaft.z)
    const hand=vector(x,y,z+reach-.748).addScaledVector(shaft,.043-slide)
    grip.lerp(hand,oneHand)
  }
  if(carry){
    const [,x,y,z,dx,dy,dz]=club
    const high=smooth(69,89,f)*(1-smooth(103,121,f))
    const pull=smooth(68,84,f)*(1-smooth(98,112,f))
    const settle=smooth(97,112,f)*(1-smooth(126,144,f))
    const out=smooth(66,84,f)*(1-smooth(113,127,f))
    const tall=long*.064+(index===6?.045:0)
    const open=index===4?.076:index===6?.038:long*.037
    const across=(height>.039?-.011:pitching?-.022:0)+open
    grip.lerp(vector(x,y+.054*high+.052*settle+tall*out,z+.039-.045*pull+across*out),carry)
    shaft.lerp(vector(dx,dy,dz),carry).normalize()
  }
  // The nine iron passes behind the neck. Tilt the shaft at the
  // same time as the grip moves back to keep the blade in its arc.
  if(early&&f>7&&f<55){
    const turning=smooth(8,13,f)*(1-smooth(40,50,f))
    const fold=smooth(7,10.5,f)*(1-smooth(10.5,16,f))
    shaft.y+=.038*turning+.045*smooth(9,15,f)*(1-smooth(22,34,f))
    shaft.x+=.131*fold
    shaft.y+=.058*fold
    grip.x-=.067*fold
    grip.y-=.043*fold
    grip.z+=.048*fold
    grip.z-=.032*smooth(16,24,f)*(1-smooth(39,44,f))+.05*smooth(44,51,f)*(1-smooth(51,55,f))
    shaft.normalize()
  }
  const shaftLength=length/Math.hypot(shaft.x,shaft.y*scale,shaft.z)
  let twist=f>=0?club[7]:early?interpolate(f,nineRoll)[1]:interpolate(f*20.25/16.5,wedgeClub)[7]
  if(pitching&&f<0)twist+=interpolate(f,wedgeRoll)[1]
  const clubQ=new Quaternion().setFromUnitVectors(vector(0,0,1),shaft)
    .multiply(rotation(90,twist,0))
  const [,x,y,z,hip,pitch,yaw,roll,nod,turn,...bends]=body.map((v,i)=>v+carry*(finish[i]-v))
  const stand=early?smooth(47,83,f):0
  const pelvis=vector(x-.057*stand,y-.017*stand,z-.074*stand+.04*long*smooth(114,146,f))
  if(early){
    bends[0]-=.72*smooth(56,69,f)+.45*smooth(83,89,f)+.22*smooth(91,97,f)-.56*smooth(109,135,f)
    // Straighten the left arm as the glove catches the shaft.
    bends[0]+=1.12*smooth(82,88,f)*(1-smooth(90,94,f))
    bends[1]-=.4*smooth(48,63,f)
  }else{
    bends[0]-=.29*smooth(102,125,f)
    bends[1]-=.39*smooth(27,42,f)*(1-smooth(43,68,f))
  }
  bends[3]-=.28*smooth(3,14,f)
  // Shift the weight over the front knee, then let the hip come
  // back under the right hand as the arms lower.
  const settle=stand*(1-smooth(93,140,f))
  const hold=smooth(5,13,f)*(1-smooth(38,60,f))
  pelvis.z+=.069*settle-.024*hold
  pelvis.y+=.004*settle-.025*hold
  bends[0]-=.23*hold
  bends[1]+=.09*smooth(-15,-10,f)*(1-smooth(-7,-2.5,f))
  const crouch=early?1-smooth(-1.5,8.5,f):pitching?1-smooth(1.5,8,f):0
  if(pitching){
    bends[2]+=.04*crouch
    bends[3]-=.13*crouch
    // Bring the trail elbow around the butt cap on a closed miss.
    bends[1]-=.615*smooth(-.58,1.35,f)*(1-smooth(1.9,4.92,f))
  }
  pelvis.y-=(pitching?.026:.021)*crouch
  pelvis.z-=(pitching?.031:.043)*crouch
  const hipQ=rotation(7,hip-18*smooth(2.4,10,f)-5*stand-3*settle,0)
  const chest=yaw+(87-yaw)*stand+4*hold
  const torsoQ=rotation(pitch-7*stand+(pitching?5.6:1)*crouch,chest,roll*(1-stand)-3.7*settle-1.6*stand)

  const headQ=rotation(nod-7*stand+2.5*crouch,turn-7*stand,0)
  const release=early?smooth(45,57,f):ironRelease(f)
  const outward=smooth(115.75,128.75,f)*(1-smooth(128.75,144.75,f))
  return {pelvis,hipQ,torsoQ,neckQ:torsoQ.clone().slerp(headQ,.51),headQ,grip,shaft,shaftLength,reach,clubQ,
    stance:.305-.006*(index-1),heel:.2*smooth(-2,1,f)+.8*smooth(.3,9.5,f),bends,armEase:.002,
    chest,release,follow:smooth(0,11,f),back:smooth(0,-9,f)*smooth(-16,-11,f),relaxed:release>.65,
    shoulder(sign,point){
      // Protract the shoulder on the outside of the arc as the
      // opposite arm folds. Keep the upper arm within reach.
      if(sign>0){
        point.x+=.047*hold-.006*settle
        point.y+=.02*hold-.012*stand
        point.z+=.019*stand+.016*hold
      }else{
        const wind=smooth(-15,-10,f)*(1-smooth(-7,-3.5,f))
        point.z+=.055*wind-.058*hold-.012*stand
        point.y-=.002*wind+.006*hold+.02*stand
      }
      if(f>9)return
      const extend=grip.clone().sub(point)
      if(extend.length()>.63)point.add(extend.setLength(Math.min(.069,(extend.length()-.63)*.68)*(1-smooth(5,9,f))))
    },
    step(sign,ankle,q){
      if(pitching)ankle.z-=sign*.033
      if(sign>0)return
      const toe=vector(0,-.075,.207)
      ankle.add(toe.clone().applyQuaternion(q))
      q.premultiply(rotation(12*this.heel,0,0))
      ankle.sub(toe.applyQuaternion(q))
      ankle.z+=.026*this.heel
    },
    hinge:hinge(f,false)*rad,grasp:1-smooth(24,46,f),relaxAmount:release*(1-.089*stand),leftGripRoll:.52*hold,
    ...(early?{
      carryByShaft:oneHand,clubRoll:.1*hold+rollHead,
      leftRelaxAmount:.18*smooth(66,75,f)*(1-smooth(86,90,f))
    }:ironSlide(f,shaft,length)),
    palm(sign,point,axis=shaft){
      if(!early)point.addScaledVector(axis,-this.gripOffset*(sign>0?1:1-release))
      if(sign>0){
        point.addScaledVector(axis,slide)
        return
      }
      if(early){
        point.x+=.16*Math.sin(Math.PI*release)
        point.z+=.023*release+.005*stand
        point.y+=.048*release+.034*stand
        return
      }
      point.y+=.072*release
      point.x+=.219*(1-smooth(119.75,132.75,f))*release
      point.z+=(.104*outward-.064*(1-smooth(118.75,127.75,f)))*release
    },
    hand(sign,q){
      if(sign<0&&release)q.slerp(rotation(86,-17,-10-15*outward),release)
    }}
}

// Lob wedge. Keep the same 744 mm span as the measured chip. The
// longer shot has a larger shoulder turn and an earlier wrist release.
// A pitch is played with lower hands and a shorter finish.
function lobPose(t,type,height,power,loft,yaw){
  const pitch=type==='Pitch'
  const deliveryType=pitch?'Pitch':'Full'
  const tempo=strokeTempo(12,deliveryType,power)
  const short=pitch?0:1-smooth(.78,.86,power)
  const turf=height?1-smooth(.022,.054,height):0
  const long=pitch?0:turf*(1-short)
  // The bigger shoulder turn starts early. Match the body to it
  // separately from the wrist set, then share the impact and carry.
  const beat=t*(1+(tempo-1)*smooth(-21,-7,t)*(1-smooth(9,31,t)))
  const motion=beat+long*.461*smooth(-19.1,-13.8,beat)*(1-smooth(-3.2,-.16,beat))
  const early=2.16*smooth(-17.23,-10.21,motion)*(1-smooth(-8.92,-2.48,motion))
  const finish=(.375*smooth(.12,1.85,motion)+.32*smooth(2.8,5.9,motion))*(1-smooth(6.2,10,motion))
  const compact=1.42*smooth(-16,-11.9,motion)*(1-smooth(-10,-4.4,motion))
  const uncoil=.35*smooth(-3.64,-1.72,motion)*(1-smooth(-1.58,-.32,motion))
  const f=motion+long*(early+finish)-short*(compact-uncoil)
  const keys=interpolate(f,pitch?lobPitch:lobFull)
  if(!pitch&&motion<-.06){
    const take=1-smooth(-.82,-.06,motion)
    if(turf)mix(keys,interpolate(motion,lobHigh),take*turf)
    if(short)mix(keys,interpolate(motion,lobShort),take*short)
  }
  const [,gx,gy,gz,sx,sy,sz,twist]=keys
  // Use face opening to interpolate between the compact stance on
  // 10 and the wider stance in the rough on 16. Move the feet and
  // the golfer without moving the impact point.
  const narrow=pitch||height>.039||loft===undefined?0:(1-2*smooth(51.5,56.7,loft/rad))*smooth(37,50,loft/rad)
  const reach=pitch?.695:.615-.059*narrow
  const grip=vector(gx,gy+height*(1-smooth(.75,1.18,gy)),gz+reach)
  const shaft=vector(sx,sy,sz).normalize()
  // Lean the shaft forward and flatten the lie before squaring the
  // normal of the blade back to the line of play.
  const delivery=pitch?rotation(-8,0,-4.5):rotation(-3,0,-7.5)
  const face=vector(.5,Math.sqrt(.75),0).applyQuaternion(delivery)
  delivery.premultiply(rotation(0,Math.atan2(face.z,face.x)/rad,0))
  strikeArc(f,grip,shaft,lobHand.clone().applyQuaternion(delivery),height,reach,deliveryType)
  // The hands drop inside on the steep downswing, bringing the
  // shaft closer to vertical before the face meets the ball.
  const press=long*smooth(-2.52,-.98,f)*(1-smooth(-.96,-.06,f))
  grip.y-=.039*press
  grip.z+=.014*press
  shaft.z+=.144*press
  shaft.y-=.067*press
  if(press)shaft.normalize()
  // Bring the hands towards the trailing shoulder to clear the neck.
  const fold=smooth(1.6,4.8,f)*(1-smooth(5.7,8.6,f))
  if(pitch){
    grip.x-=.061*smooth(.22,1.55,f)*(1-smooth(2.6,6.2,f))
  }else{
    grip.x-=.09*fold+(.116+.045*smooth(27,47,f))*smooth(6,10,f)*(1-smooth(55,68,f))
    grip.y-=.032*fold
    grip.z+=.016*fold
  }
  grip.y/=.906
  shaft.y/=.906
  const shaftLength=lobLength*shaft.length()
  shaft.normalize()
  const [,x,y,z,hip,tilt,chest,bank,nod,turn,heel]=interpolate(f,pitch?pitchBody:fullBody)
  const torsoQ=rotation(tilt,chest,bank)
  const headQ=rotation(nod,turn,0)
  const neckQ=torsoQ.clone().slerp(headQ,.51)
  const release=smooth(58,77,f)
  // Carry over the top of the arc on the vertical axis. Returning
  // towards -Z would otherwise twist the grip as the head comes down.
  const tiltAxis=90*(1-smooth(53,83,f))
  const up=vector(0,1,0).applyAxisAngle(vector(1,0,0),tiltAxis*rad)
  const still=1-smooth(-14,-11,f)
  const through=smooth(-3.8,-1.45,f)*(1-smooth(.1,2.72,f))
  const wind=pitch?0:smooth(-13.92,-7.32,f)*(1-smooth(-3.91,-.59,f))
  const inside=pitch?0:smooth(-4.95,-2.62,f)*(1-smooth(-2.25,-.56,f))
  // A smaller turn keeps the hips and knees closer to their address
  // positions. The long turn shifts the weight to the trailing foot.
  // When the face turns far off line, open up again for the delivery
  // so the leading arm can still reach the handle.
  const room=1-smooth(.018,.175,Math.abs(yaw))*smooth(-8.2,-3.5,f)
  const tuck=short*room*smooth(-13.5,-6.4,f)*(1-smooth(-3.15,-.32,f))
  const weight=long*smooth(-15.4,-9,f)*(1-smooth(-3.3,-1.4,f))
  const p={
    grip,shaft,shaftLength,reach,delivery,deliveryType,
    pelvis:vector(x,y,z),hipQ:rotation(7,hip,0),torsoQ,neckQ,headQ,heel,chest,
    stance:pitch?.176:.23,back:smooth(-14,-5,f)*(1-smooth(-4.5,-.5,f)),
    follow:smooth(0,10,f),release,relaxed:release>.6,
    ...(release?{
      carryByShaft:0,
      leftRelaxAmount:.13*release,
      relaxAmount:release*.92,
      palm(sign,point){
        if(sign>0)return
        point.x+=.093*Math.sin(Math.PI*release)+.026*release
        point.y+=.04*release
        point.z+=.049*release
      },
      hand(sign,q){
        if(sign<0)q.slerp(rotation(86,-17,-13),release)
      }
    }:{}),
    shoulder(sign,point){
      if(pitch||!height)return
      point.y+=sign>0?.022*still+.017*through:-.014*still+.004*through+.022*fold
      point.z+=.008*(still+through)-(sign<0?.016*fold:0)
      if(sign>0){
        point.x+=.028*wind
        point.y+=.044*wind-.005*weight-.044*tuck
        point.z+=.053*wind-.022*weight-.037*tuck
      }else{
        point.x+=.019*wind
        point.y+=.035*wind-.039*weight-.001*tuck
        point.z+=.038*wind+.053*weight+.038*tuck
      }
    },
    clubQ:new Quaternion().setFromUnitVectors(up,shaft)
      .multiply(rotation(tiltAxis,twist,0))
  }
  // Menu and reaction shots reuse the skeleton without addressing a ball.
  if(!height)return p
  p.gripLock=true
  p.grasp=1-smooth(32,51,f)
  p.extendShoulder=loft===undefined?Math.max(through,wind):1
  p.grip.y-=still*(.0054+.024*smooth(.022,.054,height))
  const carry=smooth(80,123,f)
  p.grip.x+=(pitch?.04:.11)*carry
  p.grip.z-=(pitch?.084:.124)*carry
  if(pitch)return p

  // Open the shoulders towards impact. Keep the leading elbow apart
  // from the trailing elbow, with the shoes planted through takeaway.
  const swivel=-.082*still-.14*through
  p.pelvis.y+=(.019+.016*narrow)*still+.006*through
  p.pelvis.z+=.018*still+.028*through
  p.torsoQ.premultiply(new Quaternion().setFromAxisAngle(vector(0,1,0),swivel))
  p.torsoQ.premultiply(new Quaternion().setFromAxisAngle(vector(1,0,0),-.046*still-.032*through))
  p.neckQ.premultiply(rotation(5*still,0,0))
  p.headQ.premultiply(rotation(7*still,0,0))
  const lag=long*smooth(-3.25,-.95,f)*(1-smooth(-.62,1.42,f))
  p.bends=[
    .761*still+.836*through+1.14*wind-.38*inside+.72*tuck-.112*lag,
    -.887*still-.494*through+.37*wind+.69*inside-.31*tuck-.55*lag
      +.35*long*smooth(-10.4,-6.7,t)*(1-smooth(-4.52,-2.6,t)),
    .41*still+.66*tuck-.25*weight,
    -.38*still-.22*tuck+.31*weight
  ]
  p.hipQ.premultiply(rotation(12*wind,15*tuck,0))
  p.pelvis.y+=.013*wind-.036*tuck
  p.pelvis.z+=.063*weight+.048*tuck
  p.torsoQ.premultiply(rotation(-6.5*weight-9.8*tuck,0,0))
  p.torsoQ.multiply(rotation(0,9*weight+31*tuck,0))
  p.armEase=.0036
  p.step=(sign,ankle)=>{ankle.z+=.017-.006*sign+.011*narrow}
  p.grip.z+=(.063*long*smooth(3.34,5.73,f)-.059*short*smooth(2.92,5.18,f))*(1-smooth(9,15,f))
  p.grip.z+=.059*narrow*(smooth(-.04,-1.03,f)*(1-still)+smooth(3,10,f))
  if(still&&narrow){
    const q=new Quaternion().setFromAxisAngle(vector(1,0,0),.101*narrow*still)
    const raised=turnClub(p,q)
    p.grip.add(raised.delta)
    p.shaft=raised.axis
    p.shaftLength=raised.span.length()
    p.clubQ=raised.q
  }
  return p
}

// Frame zero marks the instant the face meets the ball. The backstroke
// and finish slow down at opposite ends, with a common angular velocity
// through contact. The ball leaves about 1.56 times faster than the blade.
const drop=.677,across=.216
const puttingRadius=1.29
const puttingRest=-.041/puttingRadius
function puttingPose(t,club,power,height,tap){
  const rate=puttSpeed(club,power)/(30*1.56*puttingRadius)
  const quick=tap?.77:1
  const long=smooth(.045,.123,rate)
  const wind=(9-3*long)*quick,through=(10-3*long)*quick
  const back=Math.min(puttingRest,-rate*wind*.624)
  const finish=rate*through*(.72+.16*smooth(.0025,.008,rate)-.26*long)
  let angle
  if(t<=-wind){
    angle=puttingRest+(back-puttingRest)*smooth(-22,-wind,t)
  }else{
    // Cubic Hermite with slopes of one at impact and zero at each end.
    const span=t<0?-wind:through
    const end=t<0?back:finish
    const u=clamp(t/span)
    angle=end*u*u*(3-2*u)+span*rate*u*(1-u)*(1-u)
  }
  const follow=smooth(0,through,t)
  // A short follow-through lifts the hands. A longer one gets more of
  // its height from the swing arc. Keep a tap-in low through the finish.
  const lift=(tap?.003:.134-.104*smooth(.022,.052,rate))*follow*smooth(0,.029,rate)
  const clear=.012*smooth(0,-.113,angle)
  const curl=(tap?.011:.052)*smooth(0,.028,rate)
  const inside=curl*smooth(0,-wind,t)*smooth(-22,-wind,t)
  const reach=.47
  const rise=1-Math.cos(angle)
  const travel=Math.sin(angle)
  const hand=puttingRadius-drop
  const grip=vector(hand*travel,(height+drop+hand*rise+.69*lift+clear)/.906,reach-across-.35*inside-(tap?.002:.031)*follow)
  const shaft=vector(drop*travel,-drop*Math.cos(angle)+.46*lift,across-.65*inside)
    .setLength(Math.hypot(drop,across))
  shaft.y/=.906
  const shaftLength=shaft.length()
  shaft.normalize()
  const pelvis=vector(.02*angle,.923,-.033)
  const hipQ=rotation(7,angle*3,0)
  const chest=angle*12
  const torsoQ=rotation(34,chest,-angle*34)
  const looking=smooth(4,19,t)
  const headQ=rotation(53-9*looking,27*looking,0)
  const neckQ=torsoQ.clone().slerp(headQ,.51)
  return {pelvis,hipQ,torsoQ,neckQ,headQ,grip,shaft,shaftLength,reach,
    grasp:1-smooth(21,34,t),stance:.79*.245,heel:0,release:0,chest,follow:follow*.21,back:0,
    // Keep the forearms close together in the view down the line. A
    // one-handed carry supplies its own arm targets after the stroke.
    get bends(){
      const set=clamp(68*angle,-17,17)
      if(!this.palm)return [(49+set)*rad,(-55+set)*rad]
    },
    // A tap-in is played off the lead leg, with the other foot behind.
    step(sign,ankle,q){
      if(!tap)ankle.z+=.026
      else if(sign>0)ankle.z+=.074
      else{
        ankle.z-=.225
        ankle.x+=.08
        q.multiply(rotation(.6,-15,0))
      }
    }}
}

// Each family of keys is at its recorded power. Near a stock stroke
// there is a small change of tempo as the player adds or takes off power.
function strokeTempo(index,type,power){
  if(type==='Splash')return .32+.68*Math.sqrt(clamp(power/.81,0,1.3))
  const reference=index===1?.97:index===12?(type==='Pitch'?.89:.88):index===0||index===11?1:.98
  return .28+.72*Math.sqrt(clamp(power/reference,0,index===12?1.15:1.12))
}

// Calibrate the speed through impact against the selected launch.
// The club must separate from the ball even on the lightest strike.
// On a short shot keep a little more speed in a lofted face.
function swingTime(t,club,type,power,speed){
  const i=club.index
  const splash=type==='Splash',pitch=type==='Pitch'
  const tempo=strokeTempo(i,type,power)
  const velocity=speed/(pitch?24:splash?17:club.speed)
  const full=strokeTempo(i,type,1)
  const target=velocity*full*(i<2?1:1+.18*smooth(.23,.52,velocity))
  const weight=1-smooth(.55,.83,velocity)
  // A faster-than-stock launch also needs a faster face. Scale the
  // release locally so the top, impact and finish keep their timing.
  // Open wedges and explosion shots have their own release.
  const quick=i<=10?Math.max(0,velocity*full/tempo-1):0
  const rate=1+weight*(Math.min(1,target/tempo)-1)+quick*(1-smooth(.01,1.72,Math.abs(t)))
  // A blast out of deep sand can leave a slow ball despite a full
  // takeaway. Let the sand check the head only near the strike.
  const blast=splash?smooth(.52,.68,power)*smooth(1.8,3.4,speed):0
  const measured=pitch?smooth(.38,.53,power)*smooth(.52,.65,velocity):0
  if(measured===1)return {f:t,compact:0,velocity}
  const compact=(1-smooth(.25,.77,velocity))*(1-blast)
  const cap=t<0?5:clamp(.88*speed,1e-4,9)
  const u=clamp(t/cap,-1,1)
  const shortened=cap*u*(1-u*u/3)*rate
  const lag=t<0?Math.max(t,-1.6)*smooth(-6,-1.6,t):t*(1-smooth(6,31,t))
  const blend=clamp(Math.abs(t)-.24,0,.48)
  const delay=Math.min(Math.abs(t),.24)+blend*(1-blend/.96)
  const blastLag=Math.sign(t)*delay*smooth(-2,-.77,t)*(1-smooth(.52,2.9,t))
  // Let a lofted iron check as it passes through a heavy lie.
  const drag=i>=2&&i<=10?1-smooth(.93,1,velocity/Math.max(.001,power)**.67):0
  const approach=i>=6&&i<=9?1-smooth(.71,.98,velocity):1-smooth(.54,.75,velocity)
  const check=i===10?1:Math.max(drag,approach)
  const exit=smooth(0,.54,t)*(1-smooth(5,18,t))*check*(1-blast)
  const f=(compact*shortened+(1-compact)*(t+(rate-1)*(lag+(blastLag-lag)*blast)))*(1-.19*exit)
  return {f:f+(t-f)*measured,compact:compact*(1-measured),velocity}
}

export function takeBack(p,rest,w,checkSole){
  const scale=vector(1,.906,1)
  const length=p.shaft.clone().multiply(scale).length()*p.shaftLength
  // Sweep through the same side of the stance even when the wrists
  // turn past vertical. Keep tilt independent of twist around the grip.
  const angles=pose=>{
    const {x,y,z}=pose.shaft
    const a=Math.atan2(x,-y)
    return [a>Math.PI/3?a-2*Math.PI:a,Math.asin(z)]
  }
  const [a,b]=angles(p),[ar,br]=angles(rest)
  const turn=a+(ar-a)*w,bank=b+(br-b)*w
  const frame=(a,b)=>new Quaternion().setFromEuler(new Euler(Math.PI-b,0,a,'ZXY'))
  const from=frame(ar,br).invert().multiply(rest.clubQ)
  const to=frame(a,b).invert().multiply(p.clubQ)
  const q=frame(turn,bank).multiply(to.slerp(from,w))
  p.shaft.set(0,1,0).applyQuaternion(q)
  p.shaftLength=length/p.shaft.clone().multiply(scale).length()

  for(const k of ['pelvis','grip'])p[k].lerp(rest[k],w)
  for(const k of ['torsoQ','hipQ','neckQ','headQ'])p[k].slerp(rest[k],w)
  for(const k of ['back','heel','chest','leftGripRoll','hinge'])if(k in p)p[k]+=(rest[k]-p[k])*w
  if(p.bends)p.bends=p.bends.map((b,i)=>b+(rest.bends[i]-b)*w)
  if(p.gripLock){
    // Even a tiny tap begins with the shoulders and hands at address.
    const move=p.shoulder
    p.shoulder=(sign,point)=>{
      const start=point.clone()
      rest.shoulder(sign,start)
      move(sign,point)
      point.lerp(start,w)
    }
    p.extendShoulder+=(rest.extendShoulder-p.extendShoulder)*w
  }
  if(checkSole){
    // Keep the sole up as the hands move between the two planes.
    const level=rest.grip.y+rest.shaft.y*rest.shaftLength
    const tip=p.grip.y+p.shaft.y*p.shaftLength
    const lift=w*(1-w)
    p.grip.y+=clamp(level+.05*lift-tip,0,.53*lift)
  }
  return {...p,clubQ:q}
}

// Delivered loft of each fitted face before adjustments, in degrees.
const standardLoft=[10.5,14,18,20,22.5,25,28,31,34,37,41,48,52.4]

// Rotate both rig axes in unscaled metres. The change in the span
// gives the grip displacement that leaves the head in the same place.
function turnClub(p,turn){
  const scale=vector(1,.906,1)
  const span=p.shaft.clone().multiplyScalar(p.shaftLength)
  const up=span.clone().multiply(scale).normalize()
  const x=vector(1,0,0).applyQuaternion(p.clubQ).multiply(scale)
  x.projectOnPlane(up).applyQuaternion(turn)
  span.multiply(scale).applyQuaternion(turn).divide(scale)
  const axis=span.clone().normalize()
  x.divide(scale).projectOnPlane(axis).normalize()
  const q=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,axis,vector().crossVectors(x,axis)))
  const delta=p.shaft.clone().multiplyScalar(p.shaftLength).sub(span)
  return {q,span,axis,delta}
}

// Turn the complete shaft and head about the ball. Work in metres,
// then recover the two perpendicular rig axes for the wrists.
function deliverFace(p,impact,index,t,angle,yaw,turf,velocity,loft=standardLoft[index],cant=0){
  const scale=vector(1,.906,1)
  const turn=new Quaternion().setFromAxisAngle(vector(0,0,1),angle)
  turn.premultiply(new Quaternion().setFromAxisAngle(vector(0,1,0),-yaw))
  // Let the shaft roll around the delivered normal so opening the
  // face doesn't force the hands out of reach. Leave less room for
  // roll on a lofted driver to keep its broad sole clear of the turf.
  const face=vector(1,0,0).applyAxisAngle(vector(0,0,1),loft*rad).applyQuaternion(turn)
  const lob=index===12
  const limit=lob||turf&&index===1?0:turf?.025+.10*smooth(.21,-.04,angle):
    index===0?.16-.093*smooth(.13,.237,angle):index===1?.24:.42
  const lean=cant+Math.min(limit,(yaw>0?1.07:.4)*Math.abs(yaw)*smooth(.015,.085,Math.abs(yaw)))
  turn.premultiply(new Quaternion().setFromAxisAngle(face,lean))
  const {q,span,axis,delta}=turnClub(p,turn)
  // Follow the moving head into an open strike, then the hands as
  // they come through. Reverse that order on a delofted shot. Both
  // arcs meet at impact without stretching the grip-to-head span.
  const anchor=impact.shaft.clone().multiplyScalar(impact.shaftLength).multiply(scale)
  const correction=anchor.clone().applyQuaternion(turn).sub(anchor).negate().divide(scale)
  const shallow=turf?smooth(-.14,-.20,angle)*(1-smooth(.02,.5,Math.abs(t))):0
  if(lob){
    // Follow the hand path more closely on a low or pulled approach
    // to clear the thighs. On an open face keep the original height
    // of the sole even when the horizontal turn is large.
    const press=Math.max(smooth(-.053,-.198,angle),smooth(-.016,-.23,yaw))*smooth(.028,.556,-t)
    const weight=(.055+.831*press)*(1-.32*shallow)
    const cross=weight+(1-weight)*.73*smooth(.05,.46,Math.hypot(yaw,angle))
    delta.x+=(correction.x-delta.x)*cross
    delta.z+=(correction.z-delta.z)*cross
    delta.y+=(correction.y-delta.y)*weight*(1-smooth(.02,.20,angle))
    p.grip.add(delta)
  }else{
    const blend=smooth(.01,.21,Math.abs(yaw))
    const leading=smooth(-.27,.62,clamp(angle/.026,-1,1)*t)
    // Let a slow, open wedge travel closer to the original arc. Turning
    // the entire path about the ball would dig the toe into the grass.
    const open=turf?smooth(0,.16,angle)*(.83-.70*smooth(.33,.94,velocity)):0
    const weight=((1-blend)*leading+blend*(.42-.12*smooth(.04,.19,angle)))*(1-open)
    p.grip.add(delta.lerp(correction,weight*(1-.32*shallow)))
  }
  const extendShoulder=smooth(.015,.12,Math.hypot(yaw,angle))
  const armEase=Math.max(p.armEase??0,.0037*smooth(0,.07,Math.abs(angle)),.012*smooth(0,.19,Math.abs(yaw)))
  return {...p,clubQ:q,shaft:axis,shaftLength:span.length(),extendShoulder:Math.max(p.extendShoulder??0,extendShoulder),armEase}
}

export function shotPose(r,time,ground){
  const flight=r.predicted
  return swingPose(time,r.club,r.type,r.power,r.origin.y-ground,false,
    flight?.launchSpeed,flight?.launchLoft,flight?.launchYaw,flight?.firstBounce)
}

// The film looks down the line, so how far the hands stand along it, and how
// the shoulder blades slide to meet them, were never measured. From the front
// a good swing shows a long lead arm from address until the ball has gone,
// both arms stretched after it, and a trail elbow folded under the top.
export function lengthen(p,t,club,type,share=1){
  if(type==='Putt')return p
  const gone=smooth(.075,.15,t),ready=1-smooth(-.7,-.5,t),through=smooth(-.08,-.01,t)*(1-gone)
  p.slide=[(1-gone)*(.055-.022*ready)*share,(.03*through+.012*ready)*share]
  // What bend is left points the lead elbow at the hip, not up the line.
  if(p.bends)p.bends=p.bends.map((bend,i)=>i?bend:bend-(.75*ready+.6*through)*share)
  const size=type==='Full'?1:type==='Pitch'?.6:0
  if(size)p.grip.x+=.12*size*smooth(-.004,.05,t)*(1-smooth(.065,.17,t))
  if(club.index<2&&type==='Full'){
    const top=smooth(-.52,-.38,t)*(1-smooth(-.2,-.1,t))
    p.grip.x+=.055*top
    p.grip.y+=.05*top
  }
  return p
}

export const playedPose=(r,time,ground,share)=>lengthen(shotPose(r,time,ground),time,r.club,r.type,share)

// At the shorter setting the club starts three frames later
// and skips the pause at the top. Interpolate the poses so that
// crossing into a full backswing never snaps the wrists.
const halfTake=fullTake.filter(([t])=>t<=-9.5||t>=-5.5)
  .map(([t,...row])=>[t+(t<=-9.5?3:0),...row])

function highTime(t,power,speed,wide){
  const clock=t*(1+.54*(speed/38-1)*smooth(-7,-11,t))
  const a=interpolate(clock,halfTake),b=interpolate(t,fullTake)
  const w=smooth(.98,1,power)
  const [,frame,...values]=a.map((v,i)=>v+w*(b[i]-v))
  const rest=t*(1+(strokeTempo(11,'Full',power)-1)*smooth(-22,-6,t))
  return [rest+wide*(frame-rest)*(1-smooth(-.5,-.15,t)),values]
}

// The high releases are set up farther from the ball.
function openWedge(p,t,height,loft,yaw,wide){
  const scale=vector(1,.906,1)
  const reach=.17*wide
  p.reach+=reach
  const crouch=1-smooth(-.2,8.5,t)
  const wait=1-smooth(-18,-15.2,t)
  p.pelvis.y-=.053*wide*crouch
  p.pelvis.z-=.064*wide*crouch
  p.stance+=.005*wide
  p.armEase=.0025*wide
  p.extendShoulder=wide
  // Shift the weight and trail shoulder into an open face.
  const shift=wide*smooth(-6,-.4,t)*(1-smooth(.9,4.3,t))
  const across=clamp(yaw,-.28,.46)*shift
  p.pelvis.x+=.232*across
  p.pelvis.y-=.044*Math.abs(across)
  p.pelvis.z+=.063*Math.abs(across)
  p.shoulder=(sign,point)=>{
    if(sign<0)point.x+=.073*Math.max(0,across)
  }
  p.bends[2]-=.06*crouch*wide
  p.bends[3]-=.09*crouch*wide
  const after=smooth(6,15,t)
  p.grip.z-=wide*(.018*after+.045*smooth(.9,3,t)*(1-smooth(6.5,11,t)))
  const ground=wait+smooth(-2.9,-.71,t)*(1-smooth(.44,3.75,t))
  if(!ground)return p
  // Set loft first. Change lie about that face normal so the
  // grooves stay tangent to the ball as the hands come in.
  const base=48*rad
  const turn=new Quaternion().setFromAxisAngle(vector(0,0,1),ground*wide*clamp(loft-base,-.12,.14))
  const face=vector(Math.cos(base),Math.sin(base),0).applyQuaternion(turn)
  turn.premultiply(new Quaternion().setFromAxisAngle(face,-(.352-.067*smooth(.04,.142,loft-base)+.076*wait)*wide*ground))
  const up=p.shaft.clone().multiply(scale).normalize()
  const x=vector(1,0,0).applyQuaternion(p.clubQ).multiply(scale).projectOnPlane(up)
  // Transport the swing plane to the new lie in metres. Turning
  // only the shaft would send the head across the line at impact.
  const origin=vector(.062,.804*.906-RADIUS,-.232)
  const rest=origin.clone().normalize().negate()
  const normal=rest.clone().applyQuaternion(turn)
  const forward=vector(1,0,0)
  const tangent=forward.clone().projectOnPlane(rest).normalize()
  const target=forward.clone().projectOnPlane(normal).normalize()
  const orient=(a,b)=>new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(a,b,vector().crossVectors(a,b)))
  const path=orient(target,normal).multiply(orient(tangent,rest).invert())
  const track=up.clone().applyQuaternion(path)
  const adjust=new Quaternion().setFromUnitVectors(up.applyQuaternion(turn),track)
  const axis=track.divide(scale).normalize()
  x.applyQuaternion(turn).applyQuaternion(adjust)
  const moved=origin.clone().applyQuaternion(turn).sub(origin)
  p.grip.add(moved.divide(scale))
  p.grip.z+=ground*reach
  // Take out the change in tangent speed, then lift the heel
  // after contact. The more open shots descend less steeply.
  const stroke=t*(1-smooth(.025,.55,Math.abs(t)))*wide
  p.grip.addScaledVector(tangent.sub(target).divide(scale),1.18*origin.length()*stroke)
  p.grip.y+=wait*.016*wide-stroke*(.024-.013*smooth(.04,.10,loft-base)-.18*t)
  const twist=-yaw*wide*(1-smooth(.15,2.5,Math.abs(t)))
  if(twist){
    const vertical=vector(0,1,0)
    const ball=vector(0,height/.906,p.reach)
    p.grip.sub(ball).applyAxisAngle(vertical,twist).add(ball)
    axis.applyAxisAngle(vertical,twist)
    x.applyAxisAngle(vertical,twist)
  }
  x.divide(scale).projectOnPlane(axis).normalize()
  const q=orient(x,axis)
  return {...p,clubQ:q,shaft:axis}
}

export function swingPose(time, club, type, power=1, height=.054, tapIn=false, speed, loft, yaw=0, firstBounce) {
  const t=time*30
  if(type==='Putt')return puttingPose(t,club,power,height,tapIn)
  // Keep the measured checking wedge and the short partial stroke.
  const sand=club.index===11&&type==='Full'&&height<=.039&&loft!==undefined
  if(sand)speed??=launch({club,power,type}).v.length()
  const high=sand?smooth(40,49,loft/rad)*smooth(.77,.92,speed/club.speed):0
  if(t<=-25.125&&type!=='Chip'){
    const p=strokePose(t,club,type,power,height,firstBounce,loft)
    return high?openWedge(p,t,height,loft,yaw,high):p
  }
  speed??=launch({club,power,type}).v.length()
  // An almost stationary ball drops off its tee. Keep the leading
  // edge clear as it falls past the face.
  const drawBack=height>.039&&height<.06?.028*smooth(.125,1.8,t)*(1-smooth(.2,.75,speed)):0
  if(type==='Chip'){
    const short=1-smooth(2.3,4.5,speed)
    const limit=Math.max(1e-5,.75*speed)
    const through=smooth(2.85,3.63,speed)
    const release=smooth(1.65,4.4,t)*through
    const soft=short*smooth(-9,-.26,t)*(1-smooth(23,57,t))*(1-release)
    const f=t*(1+soft*(limit/Math.hypot(limit,t)-1))
    const p=chipPose(f,height,power,speed,through)
    // On a shortened follow-through draw the hands inward as the
    // trailing edge comes up. Leave room for a low ball pulled left.
    const inside=smooth(2.68,3.06,speed)*(1-smooth(3.14,3.65,speed))
    p.grip.z-=.103*inside*smooth(.64,3.4,t)*(1-smooth(5,15,t))
    p.grip.x-=drawBack
    return p
  }
  const {f,compact,velocity}=swingTime(t,club,type,power,speed)
  // A face pitched back on a turf lie can put the rear of the sole
  // underground. Keep the fitted grass and sand strikes separate.
  const tee=loft!==undefined&&type==='Full'&&height>.039
  let frame=f
  if(tee&&club.index<2){
    // A turned or delofted wood loses speed when the two grip arcs
    // are blended. Give it a little more release near impact.
    const kick=.21*yaw*yaw+.08*Math.max(0,(standardLoft[club.index]-3)*rad-loft)
    frame*=1+kick*smooth(.1,.4,velocity)*(1-smooth(.01,1.72,Math.abs(t)))
  }
  const [phase,raised]=high&&f<-.15?highTime(f,power,speed,high):[frame]
  const p=raised?wedgePose(phase,height,raised,high):strokePose(phase,club,type,power,height,firstBounce,loft,yaw)
  if(raised)p.hinge+=high*(hinge(f,true)*rad-p.hinge)
  p.grip.x-=drawBack
  p.heel*=smooth(.07,.51,velocity)
  // A fairway wood sits only a millimetre above short grass. Turn
  // the face around the ball without rocking onto the heel or toe.
  if(club.index===1&&type==='Full'&&height<=.039&&loft!==undefined&&Math.abs(t)<3.8){
    const turn=yaw*(1-smooth(.13,3.8,Math.abs(t)))*smooth(.1,.32,velocity)
    const lean=clamp(loft-14*rad,-1.8*rad,.66*rad)
    const angle=lean*(1-smooth(.16,2.5,Math.abs(t)))*smooth(.4,.9,velocity)
    if(turn||angle)return deliverFace(p,strokePose(0,club,type,power,height),club.index,t,angle,turn,true,velocity)
  }
  // A high-loft wedge also changes the shaft lean on a pitch. Keep the
  // four stock deliveries for the same physical head and grip.
  const lob=club.index===12&&(type==='Full'||type==='Pitch')
  if(lob&&loft!==undefined&&Math.abs(t)<4.1){
    const base=type==='Pitch'?54.69686:52.39779
    const through=smooth(.02,.12,velocity)
    const angle=clamp(loft-base*rad,-29*rad,16*rad)*through*(1-smooth(.16,3.5,Math.abs(t)))
    const turn=yaw*through*(1-smooth(.13,4.1,Math.abs(t)))
    // Rotate about the delivered normal to keep the handle clear
    // on mishits without changing the chosen face angle.
    const stock=type==='Full'&&!tee?.117-.161*smooth(51.9,56.6,loft/rad):0
    const room=.185*smooth(.125,-.024,angle)+.251*smooth(-.014,-.51,angle)
    const draw=smooth(0,-.28,turn)
    const roll=(stock+(room-stock)*draw)*through*(1-smooth(.26,3.3,Math.abs(t)))
    if(turn||angle||roll){
      const q=deliverFace(p,strokePose(0,club,type,power,height),12,t,angle,turn,!tee,velocity,base,roll)
      const punch=type==='Pitch'?smooth(-.085,-.286,angle):smooth(-.026,-.179,angle)
      const miss=smooth(.12,.403,Math.abs(turn))
      const low=smooth(-.25,-.51,angle)
      const swivel=new Quaternion().setFromAxisAngle(vector(0,1,0),.61*turn)
      q.torsoQ.premultiply(swivel)
      q.pelvis.x+=.061*punch+.11*turn+.079*low
      q.pelvis.y-=.074*punch+.053*miss+.096*low-.084*draw*low
      q.pelvis.z+=.008*punch+.008*miss+.009*low-.076*draw
      // Shallow the angle of attack on the most open faces.
      q.grip.y+=.012*frame*smooth(.14,.261,angle)*(1-smooth(.03,.43,Math.abs(frame)))
      // Leave room at the knees as the handle swings down. The butt
      // passes close on an open miss and the glove on a low draw.
      const open=.029*smooth(.18,.41,turn)*smooth(.1,.89,-t)*(1-smooth(1.17,3.42,-t))
      const closed=type==='Full'?.026*smooth(.004,.048,-yaw)*smooth(.014,.105,base*rad-loft):0
      q.grip.z+=open+closed*smooth(.2,1.22,-t)*(1-smooth(2.01,3.9,-t))
      q.extendShoulder=1
      return q
    }
  }
  // The pitching wedge uses the shallower delivery off tight turf.
  const turf=club.index===9&&type==='Full'&&loft!==undefined&&height<=.039
  if(!lob&&(tee||turf)&&Math.abs(t)<4.1){
    const wedge=turf?smooth(.02,.12,velocity):0
    const shift=clamp(loft-standardLoft[club.index]*rad,(turf?-12:-10)*rad,14*rad)
    const through=(1-smooth(.16,2.5,Math.abs(t)))*(turf?wedge:smooth(.4,.9,velocity))
    const angle=shift*through
    const turn=yaw*(1-smooth(.13,turf?2.65:4.1,Math.abs(t)))*(turf?wedge:smooth(.10,.4,velocity))
    if(turn||angle)return deliverFace(p,strokePose(0,club,type,power,height),club.index,t,angle,turn,turf,velocity)
  }
  if(compact&&t<0){
    const rest=1-smooth(-25.125,-25.125+20*compact,t)
    if(rest){
      const start=strokePose(-30,club,type,power,height,firstBounce,loft)
      return takeBack(p,start,rest,club.index<=10||lob)
    }
  }
  return high?openWedge(p,phase,height,loft,yaw,high):p
}

function strokePose(t,club,type,power,height,firstBounce,loft,yaw=0){
  if(type==='Splash')return splashPose(t,height,power)
  if(club.index<=1)return woodPose(t,power,height,club.index===0)
  if(club.index===11){
    const tempo=strokeTempo(11,'Full',power)
    return wedgePose(t*(1+(tempo-1)*smooth(-22,-6,t)*(1-smooth(9,40,t))),height)
  }
  if(club.index===12)return lobPose(t,type,height,power,loft,yaw)
  return ironStroke(t,club.index,height,power,firstBounce)
}

// A two-link chain with an explicit bend plane prevents elbow/knee flipping.
export function jointBetween(start,end,pole,a,b,twist=0,ease=0) {
  const dir=end.clone().sub(start)
  const d=Math.max(.001,dir.length())
  dir.divideScalar(d)
  const along=clamp((d*d+a*a-b*b)/(2*d),0,d)
  // Ease into full extension as the altered grip path straightens
  // the elbow. A hard clamp can make the forearm snap between ticks.
  const bend=a*a-along*along
  const soften=ease?ease*Math.log1p(Math.exp(-Math.abs(bend-.00009)/ease)):0
  const height=Math.sqrt(Math.max(.00009,bend)+soften)
  pole.addScaledVector(dir,-dir.dot(pole)).normalize()
  if(twist)pole.applyAxisAngle(dir,twist)
  return pole.multiplyScalar(height)
    .addScaledVector(dir,along).add(start)
}
