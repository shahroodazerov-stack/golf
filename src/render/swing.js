import { Euler,Matrix4,Quaternion,Vector3 } from 'three'
import { clamp, smooth, RADIUS, puttSpeed, launch } from '../game/physics.js'
import { chipClub, chipImpact, chipBody, shortChip } from './chip.js'
import { wedgeBody, wedgeClub } from './wedge.js'
import { woodBody, woodClub, woodStrike, driverOffset } from './wood.js'
import { lobFull, lobPitch, fullBody, pitchBody, sandLow, sandHigh } from './lob.js'
import { CONTACT } from '../game/round.js'

// Base motion for irons. +X points downrange and +Z runs from the feet to the ball.
// Frame, pelvis XYZ, hip/chest yaw, tilt, roll, grip XYZ, shaft direction.
// Grip and club head positions use rays through the measured screen positions
// at 640x360. Depth and occluded poses are inferred from reach and club length.
const opening=[
  [473,0,.946,-.031, 0,0,31,0, .018,.774,.304, -.02,-.77,.64],
  [476,-.008,.944,-.032,-4,-12,31,-1, -.135,.79,.298, -.23,-.755,.614],
  [478,-.017,.943,-.031,-10,-22,31,-3, -.26,.81,.277, -.407,-.703,.579],
  [479,-.023,.942,-.031,-13,-28,31,-4, -.33,.824,.258, -.56,-.65,.52],
  [480,-.03,.941,-.032,-16,-35,31,-5, -.4,.835,.24, -.77,-.5,.398],
  [481,-.035,.94,-.035,-20,-41,31,-6, -.48,.871,.218, -.92,-.305,.24],
  [482,-.041,.939,-.036,-23,-47,31,-7, -.53,.941,.178, -.997,-.07,-.028],
  [483,-.046,.938,-.038,-27,-54,31,-8, -.56,1.013,.123, -.94,.235,-.244],
  [484,-.05,.938,-.04,-31,-61,31,-9, -.56,1.134,.049, -.798,.43,-.421],
  [485,-.052,.939,-.043,-35,-70,31,-10, -.56,1.27,-.01, -.52,.684,-.51],
  [486,-.051,.94,-.046,-38,-80,31,-10, -.52,1.442,-.059, .125,.86,-.501],
  [487,-.049,.941,-.05,-40,-86,31,-10, -.50,1.578,-.048, .688,.689,-.23],
  [488,-.044,.942,-.05,-42,-90,32,-10, -.46,1.64,-.015, .925,.38,.016],
  [490,-.033,.942,-.048,-44,-94,32,-10, -.44,1.664,.015, .976,.077,.201],
  [492,.003,.938,-.046,-34,-93,33,-9, -.41,1.611,.022, .943,.257,.21],
  [493,.024,.929,-.044,-24,-86,34,-8, -.405,1.542,.028, .845,.533,.046],
  [494,.052,.92,-.042,-12,-74,35,-7, -.42,1.456,.044, .637,.75,-.175],
  [495,.074,.91,-.033,3,-56,35,-5, -.43,1.27,.093, .183,.881,-.435],
  [496,.094,.91,-.025,18,-34,35,-3, -.39,1.047,.204, -.605,.638,-.478],
  [497,.114,.916,-.02,29,-12,35,1, -.245,.875,.335, -.993,.045,-.11],
  [498,.128,.927,-.017,38,9,34,6, -.024,.81,.351, -.36,-.69,.624],
  [CONTACT,.133,.93,-.015,41,15,34,8, .07,.774,.308, -.073,-.746,.66],
  [499,.142,.934,-.013,48,32,33,12, .265,.865,.28, .751,-.481,.453],
  [500,.152,.938,-.011,55,50,29,14, .51,.961,.233, .998,-.057,.02],
  [501,.158,.943,-.011,61,67,24,13, .61,1.182,.168, .641,.47,-.607],
  [502,.167,.949,-.01,66,78,20,11, .66,1.403,.127, -.15,.633,-.758],
  [503,.176,.956,-.008,72,89,16,9, .65,1.599,.031, -.494,.467,-.733],
  [504,.187,.968,-.006,78,98,12,7, .62,1.705,-.052, -.906,.158,-.394],
  [505,.199,.981,-.004,81,105,9,6, .57,1.733,-.095, -.979,-.049,.195],
  [506,.21,.991,0,84,110,7,5, .51,1.734,-.11, -.799,-.239,.552],
  [507,.221,.997,.004,86,114,5,4, .45,1.723,-.082, -.39,-.54,.745],
  [509,.237,1.003,.012,89,119,2,3, .37,1.696,-.024, -.197,-.475,.858],
  [513,.25,1.008,.019,91,123,-1,2, .32,1.681,.0, -.16,-.36,.92],
  [522,.256,1.01,.024,92,123,-2,1, .311,1.676,.009, -.17,-.34,.93],
  [557,.25,1.009,.024,91,119,-2,1, .32,1.68,.012, -.19,-.34,.92],
  [585,.232,1,.022,82,109,-1,1, .355,1.635,.023, -.66,.49,.56],
  [599,.218,.993,.017,75,95,1,0, .533,1.473,.006, -.43,.902,-.019],
  [616,.201,.99,.008,70,84,3,0, .619,1.21,-.041, -.125,.991,.042],
  [649,.16,.979,.002,61,78,4,0, .552,1.005,-.028, .07,.99,.095]
]
const rad=Math.PI/180
const vector=(...args)=>new Vector3(...args)
const rotation=(x,y,z)=>new Quaternion().setFromEuler(new Euler(x*rad,y*rad,z*rad,'XYZ'))

// Nine iron, frames relative to the strike. Each sample maps the torso
// to the opening swing and supplies an independent grip and shaft axis.
// Depth follows the continuous branch of the ray / club-length solution.
const nine=[
  [-16.5,473.0,0.0251,0.7824,0.39,-0.03,-0.899,0.435],
  [-15.5,474.5,-0.05209,0.80219,0.39739,-0.67994,-0.65929,0.32097],
  [-14.5,477.0,-0.1832,0.86501,0.39023,-0.9135,-0.35941,0.19063],
  [-13.5,479.3,-0.33481,0.97596,0.38557,-0.97744,0.00825,-0.21106],
  [-12.5,481.0,-0.46464,1.07009,0.34564,-0.91231,0.37348,-0.16796],
  [-11.5,482.5,-0.54681,1.17765,0.33194,-0.57999,0.72325,-0.37485],
  [-10.5,484.0,-0.64157,1.31496,0.31187,-0.22689,0.86815,-0.44141],
  [-9.5,485.5,-0.55781,1.44252,0.25918,0.05402,0.89626,-0.44023],
  [-8.5,487.0,-0.49797,1.55576,0.2331,0.42052,0.81549,-0.39768],
  [-7.5,489.0,-0.44988,1.61054,0.20726,0.66467,0.69088,-0.28444],
  [-6.5,491.0,-0.42554,1.61135,0.20447,0.70235,0.65785,-0.2719],
  [-5.5,493.0,-0.41863,1.51067,0.21713,0.63087,0.61367,-0.47479],
  [-4.5,494.0,-0.44488,1.3018,0.26076,0.30825,0.7281,-0.61225],
  [-3.5,495.0,-0.47796,1.08903,0.33791,-0.27007,0.71177,-0.64842],
  [-2.5,496.0,-0.39809,0.92871,0.40376,-0.792,0.27352,-0.54583],
  [-1.5,497.17,-0.21881,0.81225,0.39976,-0.85579,-0.51558,0.04234],
  [-0.5,498.0,-0.02237,0.79755,0.41911,-0.64804,-0.65801,0.38349],
  [0.0,498.125,0.0786,0.7831,0.4102,-0.098,-0.902,0.418],
  [0.5,499.0,0.204,0.892,0.416,0.529,-0.742,0.411],
  [1.5,500.0,0.48,1.095,0.378,0.996,0.042,-0.07],
  [2.5,501.7,0.65052,1.39772,0.28561,0.32588,0.89643,-0.30034],
  [3.5,503.0,0.6293,1.63342,0.17159,-0.30776,0.92979,-0.20193],
  [4.5,504.4,0.6009,1.73654,0.12176,-0.67293,0.73882,0.03623],
  [5.5,505.7,0.5307,1.72338,0.08495,-0.76927,0.52552,0.36339],
  [6.5,506.8,0.48574,1.72267,0.05461,-0.7381,0.145,0.65892],
  [8.5,508.0,0.43972,1.74634,0.04876,-0.57206,-0.25776,0.77866],
  [10.5,511.0,0.37448,1.76356,0.06182,-0.29768,-0.4331,0.85077],
  [14.5,514.0,0.33385,1.81585,0.05645,-0.22976,-0.50321,0.83306],
  [22.0,522.0,0.345,1.755,0.067,-0.356,-0.437,0.827],
  [39.0,536.0,0.34,1.746,0.069,-0.361,-0.312,0.873],
  [48.0,545.0,0.339,1.72,0.065,-0.418,-0.185,0.884],
  [54.0,553.0,0.35,1.597,0.066,-0.362,0.611,0.763],
  [61.0,579.0,0.41,1.319,0.019,-0.16,0.984,0.099],
  [69.0,593.0,0.44,1.21,-0.043,0.195,0.951,-0.229],
  [76.0,601.0,0.43,1.06,-0.056,0.344,0.832,-0.416],
  [86.0,620.0,0.411,0.871,-0.067,0.369,0.319,-0.878],
  [95.0,631.0,0.38,0.824,-0.078,0.119,-0.445,-0.885],
  [108.0,642.0,0.328,0.85,-0.094,-0.121,-0.663,-0.739],
  [125.0,649.0,0.26,0.862,-0.042,-0.394,-0.58,-0.718],
  [146.0,649.0,0.238,0.859,-0.038,-0.441,-0.398,-0.804]
]

export function interpolate(f,keys=opening) {
  const i=Math.max(1,keys.findIndex(k=>k[0]>=clamp(f,keys[0][0],keys.at(-1)[0])))
  const a=keys[Math.max(i-2,0)], b=keys[i-1], c=keys[i], d=keys[Math.min(i+1,keys.length-1)]
  const dt=c[0]-b[0],t=clamp((f-b[0])/dt)
  return b.map((v,j)=>{
    const m0=dt*(c[j]-a[j])/(c[0]-a[0]),m1=dt*(d[j]-v)/(d[0]-b[0])
    return v+(c[j]-v)*t*t*(3-2*t)+t*(1-t)*((1-t)*m0-t*m1)
  })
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
  hand.y+=height+((sand?-.024:-.012)-along*tangent.y)*f+(sand?.19:pitch?.262:.082)*f*f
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
    delivery,deliveryType:'Splash',
    clubQ:new Quaternion().setFromUnitVectors(vector(0,0,1),shaft)
      .multiply(rotation(90,twist-47*lower,0)),
    step(sign,ankle,q){
      ankle.z-=sign*.097
      q.multiply(rotation(0,sign*9,0))
    }}
}

// The sand wedge sets the wrists earlier than the woods. Return the
// club to vertical before letting the right arm fall away from the grip.
function wedgePose(t,height){
  const [,x,y,z,hip,pitch,chest,roll,nod,turn,...bends]=interpolate(t,wedgeBody)
  const [,gx,gy,gz,sx,sy,sz,twist]=interpolate(t,wedgeClub)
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
  const release=smooth(104.75,119.75,t)
  const outward=smooth(115.75,128.75,t)*(1-smooth(128.75,144.75,t))
  return {pelvis:vector(x,y,z),hipQ:rotation(7,hip,0),torsoQ,headQ,
    neckQ:torsoQ.clone().slerp(headQ,.51),bends,grip,shaft,clubQ,shaftLength,reach,
    stance:.245,heel:smooth(.75,11.75,t),chest,release,
    back:smooth(-.25,-8.25,t)*smooth(-20.25,-12.25,t),
    follow:smooth(-.25,10.75,t),relaxed:release>.65,
    palm(sign,point){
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
  const mix=(a,b,w)=>{
    for(let i=1;i<a.length;i++)a[i]+=(b[i]-a[i])*w
  }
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
    carryByShaft:smooth(58,63,t),leftRelaxAmount:.23*loose,relaxAmount:.18*loose+release,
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
    // The hands turn as a pair through impact. Spread pronation over
    // the downswing so the lead wrist cannot flip around the handle.
    leftGripRoll:-.69*smooth(-2.65,-.98,f)+1.33*smooth(-.98,.12,f)-.64*smooth(.12,2.15,f),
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

function ironStroke(t,index,height,power){
  const [length,reach,offset,speed]=ironSet[index-2]
  const scale=.906
  const tempo=strokeTempo(index,'Full',power)
  const long=clamp((5-index)/3)
  const clock=t*(1-.194*long*smooth(0,-9,t))*(1+(tempo-1)*smooth(-24,-6,t)*(1-smooth(23,57,t)))
  const u=clamp(clock+16.5)
  const f=clock-u*(1-u)**2 // Start at rest without shifting the next measured key.
  const [,frame,gx,gy,gz,sx,sy,sz]=interpolate(f,nine)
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
    const depth=offset+.02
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
  grip.x-=smooth(5.75,9.75,f)*(.103*(1-smooth(15,26,f))+.041*(1-smooth(45,65,f)))
  const shaftLength=length/Math.hypot(shaft.x,shaft.y*scale,shaft.z)
  const twist=interpolate(f<0?f*20.25/16.5:f,wedgeClub)[7]
  const clubQ=new Quaternion().setFromUnitVectors(vector(0,0,1),shaft)
    .multiply(rotation(90,twist,0))
  return {frame,grip,shaft,shaftLength,reach,clubQ,f}
}

// Lob wedge. Keep the same 744 mm span as the measured chip. The
// longer shot has a larger shoulder turn and an earlier wrist release.
// A pitch is played with lower hands and a shorter finish.
function lobPose(t,type,height,power){
  const pitch=type==='Pitch'
  const deliveryType=pitch?'Pitch':'Full'
  const tempo=strokeTempo(12,deliveryType,power)
  const f=t*(1+(tempo-1)*smooth(-21,-7,t)*(1-smooth(9,31,t)))
  const [,gx,gy,gz,sx,sy,sz,twist]=interpolate(f,pitch?lobPitch:lobFull)
  const reach=pitch?.695:.615
  const grip=vector(gx,gy+height*(1-smooth(.75,1.18,gy)),gz+reach)
  const shaft=vector(sx,sy,sz).normalize()
  // Lean the shaft forward and flatten the lie before squaring the
  // normal of the blade back to the line of play.
  const delivery=pitch?rotation(-8,0,-4.5):rotation(-3,0,-7.5)
  const face=vector(.5,Math.sqrt(.75),0).applyQuaternion(delivery)
  delivery.premultiply(rotation(0,Math.atan2(face.z,face.x)/rad,0))
  strikeArc(f,grip,shaft,lobHand.clone().applyQuaternion(delivery),height,reach,deliveryType)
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
  return {
    grip,shaft,shaftLength,reach,delivery,deliveryType,
    pelvis:vector(x,y,z),hipQ:rotation(7,hip,0),torsoQ,neckQ,headQ,heel,chest,
    stance:pitch?.176:.23,back:smooth(-14,-5,f)*(1-smooth(-4.5,-.5,f)),
    follow:smooth(0,10,f),release,relaxed:release>.6,
    // Ease the rotation of the glove through the point where the
    // forearm passes almost parallel to the shaft.
    leftGripRoll:pitch?
      1.69*(smooth(-.345,.433,f)-smooth(-1.26,1.35,f)):
      2.08*(smooth(-.322,.322,f)-smooth(-1.28,1.11,f)),
    shoulder(sign,point){
      if(sign<0&&!pitch){
        point.y+=.022*fold
        point.z-=.016*fold
      }
    },
    clubQ:new Quaternion().setFromUnitVectors(vector(0,0,1),shaft)
      .multiply(rotation(90,twist,0))
  }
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
    stance:.79*.245,heel:0,release:0,chest,follow:follow*.21,back:0,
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

function takeBack(p,rest,w,checkSole){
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
  for(const k of ['back','heel','chest','leftGripRoll'])if(k in p)p[k]+=(rest[k]-p[k])*w
  if(p.bends)p.bends=p.bends.map((b,i)=>b+(rest.bends[i]-b)*w)
  if(checkSole){
    // Keep the sole up as the hands move between the two planes.
    const level=rest.grip.y+rest.shaft.y*rest.shaftLength
    const tip=p.grip.y+p.shaft.y*p.shaftLength
    const lift=w*(1-w)
    p.grip.y+=clamp(level+.05*lift-tip,0,.53*lift)
  }
  return {...p,clubQ:q}
}

// Dynamic loft of each fitted face on the tee, in degrees.
const standardLoft=[10.5,14,18,20,22.5,25,28,31,34,37,41,48,52.4]

// Turn the complete shaft and head about the ball. Work in metres,
// then recover the two perpendicular rig axes for the wrists.
function setLean(p,angle,impact,t){
  const scale=vector(1,.906,1)
  const turn=new Quaternion().setFromAxisAngle(vector(0,0,1),angle)
  const span=p.shaft.clone().multiplyScalar(p.shaftLength)
  const up=span.clone().multiply(scale).normalize()
  const x=vector(1,0,0).applyQuaternion(p.clubQ).multiply(scale)
  x.projectOnPlane(up).applyQuaternion(turn)
  span.multiply(scale).applyQuaternion(turn).divide(scale)
  const axis=span.clone().normalize()
  x.divide(scale).projectOnPlane(axis).normalize()
  const q=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,axis,vector().crossVectors(x,axis)))
  // Follow the moving head into an open strike, then the hands as
  // they come through. Reverse that order on a delofted shot. Both
  // arcs meet at impact without stretching the grip-to-head span.
  const delta=p.shaft.clone().multiplyScalar(p.shaftLength).sub(span)
  const anchor=impact.shaft.clone().multiplyScalar(impact.shaftLength).multiply(scale)
  const correction=anchor.clone().applyQuaternion(turn).sub(anchor).negate().divide(scale)
  const weight=smooth(-.27,.62,Math.sign(angle)*t)
  p.grip.add(delta.lerp(correction,weight))
  return {...p,clubQ:q,shaft:axis,shaftLength:span.length(),armEase:.0037*smooth(0,.07,Math.abs(angle))}
}

export function swingPose(time, club, type, power=1, height=.054, tapIn=false, speed, loft) {
  const t=time*30
  if(type==='Putt')return puttingPose(t,club,power,height,tapIn)
  if(t<=-25.125&&type!=='Chip')return strokePose(t,club,type,power,height)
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
  const p=strokePose(f,club,type,power,height)
  p.grip.x-=drawBack
  p.heel*=smooth(.07,.51,velocity)
  // A face pitched back on a turf lie can put the rear of the sole
  // underground. Keep the fitted grass and sand strikes separate.
  if(loft!==undefined&&type==='Full'&&height>.039&&velocity>.4&&Math.abs(t)<2.5){
    const shift=clamp(loft-standardLoft[club.index]*rad,-10*rad,14*rad)
    const angle=shift*(1-smooth(.16,2.5,Math.abs(t)))*smooth(.4,.9,velocity)
    return setLean(p,angle,strokePose(0,club,type,power,height),t)
  }
  if(compact&&t<0){
    const rest=1-smooth(-25.125,-25.125+20*compact,t)
    if(rest)return takeBack(p,strokePose(-30,club,type,power,height),rest,club.index<=10)
  }
  return p
}

function strokePose(t,club,type,power,height){
  if(type==='Splash')return splashPose(t,height,power)
  if(club.index<=1)return woodPose(t,power,height,club.index===0)
  const iron=clamp((club.index-1)/10)
  const reach=.94-.264*iron-.131*smooth(.65,1,iron)
  const behind=t<=0 ? smooth(0,-24,t) : smooth(0,20,t)
  const f=t*(1-.4*behind*Math.max(0,.97-power))
  if(club.index===11&&type==='Full'){
    const tempo=strokeTempo(11,'Full',power)
    return wedgePose(t*(1+(tempo-1)*smooth(-22,-6,t)*(1-smooth(9,40,t))),height)
  }
  if(club.index===12)return lobPose(t,type,height,power)
  const stroke=club.index>=2&&club.index<=10?ironStroke(t,club.index,height,power):null
  const pose=interpolate(stroke?.frame??CONTACT+f)
  let [,x,y,z,hip,chest,tilt,roll,gx,gy,gz,sx,sy,sz]=pose
  const neutral=opening[0]
  const back=smooth(0,-9,t)*smooth(-25,-14,t)
  const through=smooth(0,11,t)
  // Side bend is sustained through the finish as the player watches the ball.
  tilt+=smooth(4,15,t)*19-smooth(70,118,t)*9
  gy-=smooth(6,13,t)*.044*(1-smooth(16,32,t))
  gx+=smooth(5,13,t)*.18*(1-smooth(68,95,t))
  gz-=smooth(5,13,t)*.045*(1-smooth(68,95,t))
  if(stroke){
    z+=.042+.116*smooth(1,19,t)*(1-smooth(69,105,t))+.06*smooth(83,129,t)
    const address=1-smooth(-16.5,-7,stroke.f)
    z-=address*.046
    tilt-=address*7
    const stand=smooth(47,83,t)
    tilt+=(1-tilt)*stand
    chest+=(86-chest)*stand
    roll*=1-.97*stand
  }
  const pitch=iron*5
  const grip=stroke?.grip??vector(gx,gy,gz)
  const shaft=stroke?.shaft??vector(sx,sy,sz).normalize()
  let shaftLength=stroke?.shaftLength
  if(!stroke){
    const address=vector(neutral[8],neutral[9],neutral[10])
    const target=vector(0,height/.906,reach)
    shaftLength=address.distanceTo(target)
    const contact=1-smooth(0,.28,Math.abs(t))
    if(t<-19)shaft.lerp(target.clone().sub(address).normalize(),smooth(-19,-26,t)).normalize()
    shaft.lerp(target.clone().sub(grip).normalize(),contact).normalize()
    grip.y+=.003*Math.sin(t*.09)*(1-back)*(1-through)
  }
  const pelvis=vector(x,y-.018,z-.012)
  const torsoQ=rotation(tilt+pitch+1,chest,roll+2*back)
  const hipQ=rotation(7,hip,0)
  const looking=smooth(3,15,t)
  const headQ=rotation((47+pitch)*(1-looking)+looking*19,looking*94-back*9,0)
  if(stroke)headQ.slerp(rotation(5,86,0),smooth(45,86,t))
  const neckQ=torsoQ.clone().slerp(headQ,.51)
  return {pelvis,hipQ,torsoQ,neckQ,headQ,grip,shaft,shaftLength,reach:stroke?.reach??reach,clubQ:stroke?.clubQ,
    stance:.305-.06*iron,heel:.58*smooth(-4,0,t)+.42*smooth(0,10,t),
    release:stroke?smooth(48,64,t):smooth(155,178,t),chest,follow:through,back}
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
