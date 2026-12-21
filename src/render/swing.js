import { Euler,Quaternion,Vector3 } from 'three'
import { clamp, smooth, RADIUS } from '../game/physics.js'
import { chipClub, chipImpact, chipBody, shortChip } from './chip.js'
import { wedgeBody, wedgeClub } from './wedge.js'
import { woodBody, woodClub, woodStrike, driverOffset } from './wood.js'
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
  [-15.5,474.5,-0.047,0.8029,0.3935,-0.7639,-0.5701,0.3024],
  [-14.5,477.0,-0.1824,0.8648,0.3866,-0.9391,-0.2925,0.1803],
  [-13.5,479.3,-0.3352,0.9723,0.3819,-0.9885,0.008,-0.151],
  [-12.5,481.0,-0.4648,1.0648,0.3428,-0.9377,0.3253,-0.122],
  [-11.5,482.5,-0.5409,1.1731,0.328,-0.6762,0.6641,-0.319],
  [-10.5,484.0,-0.6044,1.3133,0.3034,-0.3482,0.8433,-0.4093],
  [-9.5,485.5,-0.545,1.442,0.253,0.1826,0.8788,-0.4409],
  [-8.5,487.0,-0.4959,1.5572,0.2284,0.49,0.782,-0.3853],
  [-7.5,489.0,-0.4494,1.6129,0.2033,0.7108,0.6489,-0.2717],
  [-6.5,491.0,-0.4252,1.6132,0.2006,0.7444,0.6157,-0.2586],
  [-5.5,493.0,-0.4177,1.5119,0.2131,0.6859,0.5734,-0.4482],
  [-4.5,494.0,-0.4389,1.307,0.2558,0.4268,0.6838,-0.5918],
  [-3.5,495.0,-0.426,1.0862,0.3329,-0.447,0.6784,-0.5831],
  [-2.5,496.0,-0.3953,0.9312,0.4011,-0.8533,0.2566,-0.4539],
  [-1.5,497.17,-0.2164,0.8126,0.3985,-0.9027,-0.4276,0.0474],
  [-0.5,498.0,-0.016,0.7996,0.4154,-0.7419,-0.5677,0.3568],
  [0.0,498.125,0.0786,0.7831,0.4102,-0.098,-0.902,0.418],
  [0.5,499.0,0.2721,0.8989,0.408,0.9301,-0.2839,0.2329],
  [1.5,500.0,0.5332,1.0855,0.3779,0.9987,-0.0474,0.0158],
  [2.5,501.7,0.6529,1.3929,0.2845,0.3819,0.8744,-0.2992],
  [3.5,503.0,0.6519,1.6314,0.169,-0.4354,0.8819,-0.1809],
  [4.5,504.4,0.6035,1.7366,0.1179,-0.7447,0.6655,0.0503],
  [5.5,505.7,0.5315,1.727,0.0803,-0.8242,0.4501,0.3436],
  [6.5,506.8,0.4865,1.7263,0.0498,-0.7973,0.1093,0.5936],
  [8.5,508.0,0.4422,1.7481,0.0439,-0.6587,-0.2398,0.7132],
  [10.5,511.0,0.3841,1.7642,0.0559,-0.426,-0.4086,0.8072],
  [14.5,514.0,0.3487,1.7899,0.0501,-0.3537,-0.4782,0.8039],
  [22,522,.345,1.755,.067,-.356,-.437,.827],
  [39,536,.34,1.746,.069,-.361,-.312,.873],
  [48,545,.339,1.72,.065,-.418,-.185,.884],
  [54,553,.35,1.597,.066,-.362,.611,.763],
  [61,579,.41,1.319,.019,-.16,.984,.099],
  [69,593,.44,1.21,-.043,.195,.951,-.229],
  [76,601,.43,1.06,-.056,.344,.832,-.416],
  [86,620,.411,.871,-.067,.369,.319,-.878],
  [95,631,.38,.824,-.078,.119,-.445,-.885],
  [108,642,.328,.85,-.094,-.121,-.663,-.739],
  [125,649,.26,.862,-.042,-.394,-.58,-.718],
  [146,649,.238,.859,-.038,-.441,-.398,-.804]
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

// A greenside bunker swing starts with a wide open stance. The wrists
// set early, then uncock as the club cuts under the ball. Use a shorter
// finish than the full wedge and keep the face open on the way through.
function splashPose(t,height,power){
  const reach=.962
  const takeaway=smooth(-13.2,-4,t)*(1-smooth(-4,-.16,t))
  const hinge=smooth(-11,-4,t)*(1-smooth(-3.1,0,t))
  const rotate=smooth(-4.22,5.1,t)
  const follow=smooth(0,8.36,t)
  const release=smooth(0,12,t)
  const settle=smooth(25,57,t)
  const amount=.84+.17*power
  const pelvis=vector(.124*rotate-.031*takeaway,.867+.057*follow,-.064)
  const hipQ=rotation(6,4-23*takeaway+56*rotate,0)
  const torsoQ=rotation(36-24*follow,-54*takeaway+91*rotate,-7*takeaway+18*follow-11*settle)
  const headQ=rotation(53-37*release,96*release-6*takeaway,3*follow)
  const neckQ=torsoQ.clone().slerp(headQ,.51)
  const address=vector(.024,.737+height*.24,.329)
  const target=vector(0,height/.906,reach)
  const shaft=target.clone().sub(address)
  const shaftLength=shaft.length()
  const grip=address.clone().lerp(vector(-.48,1.162,.172),takeaway*amount)
  grip.lerp(vector(.681,1.236,-.351),follow)
  grip.lerp(vector(.598,1.095,-.344),settle)
  const angle=2.76*release-2.77*hinge
  const edge=smooth(4,13,t)
  shaft.normalize()
  shaft.x+=Math.sin(angle)*(.77-.51*edge)
  shaft.y=-.813*Math.cos(angle)
  shaft.z-=.99*hinge+1.33*smooth(0,6,t)-.62*edge+.11*settle
  shaft.normalize().lerp(target.sub(grip).normalize(),1-smooth(0,1.5,Math.abs(t))).normalize()
  const lower=power<.74?smooth(38,76,t):0
  if(lower){
    grip.lerp(vector(.451,.94,.061),lower)
    shaft.lerp(vector(-.99,-.19,.31),lower).normalize()
    torsoQ.slerp(rotation(6,81,3),lower)
  }
  return {pelvis,hipQ,torsoQ,headQ,neckQ,grip,shaft,shaftLength,reach,stance:.297,
    heel:.093*rotate,release:lower,follow,back:takeaway,chest:91*rotate-54*takeaway,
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
  // Measure roll from +Z. A rotation from straight up is ambiguous
  // when the golfer lets the club hang vertically at his side.
  const clubQ=new Quaternion().setFromUnitVectors(vector(0,0,1),shaft)
    .multiply(rotation(90,twist,0))
  const target=vector(0,RADIUS/.906,reach)
  const shaftLength=vector(.028,.806,.261).distanceTo(target)
  // Keep the same length on a tee. Raise the entire arc near the turf.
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
function chipPose(t,height,power){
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
  const soft=(1-Math.sqrt(clamp(power/.19)))*(1-smooth(0,24,t))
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
  const length=.744
  const shaftLength=length*shaft.length()
  shaft.normalize()
  const grip=vector(gx,(gy+height-RADIUS)/.906,gz)
  // Interpolate height at the sole near the turf. This puts the low
  // point at contact without stopping the horizontal part of the arc.
  const lift=(.024+.041*drive)*(1-soft)*t*t
  const gap=height/.906-grip.y-shaft.y*shaftLength
  grip.y+=Math.max(gap,(gap+lift/.906)*(1-smooth(.25,.9,Math.abs(t))))
  const torsoQ=rotation(pitch,chest,bank)
  const headQ=rotation(nod,turn,0)
  const neckQ=rotation(neck,0,0).multiply(torsoQ.clone().slerp(headQ,.51))
  // As the club comes upright the shaft slides down through both hands.
  // Let the right arm swing clear of the belt before it falls to the side.
  const slide=(.13*smooth(63,73,t)+.44*smooth(66,81,t)+.09*smooth(87,100,t))*shaftLength/length
  const loose=smooth(60,68,t)*(1-smooth(79,86,t))
  const release=smooth(86,100,t)
  grip.addScaledVector(shaft,-slide)
  return {pelvis:vector(x,y,z),hipQ:rotation(17-11*smooth(25,88,t),hip,0),torsoQ,headQ,neckQ,
    bends:[el,er,kl,kr],grip,shaft,shaftLength,reach,stance:.158,chest,release,
    leftRelaxAmount:.23*loose,relaxAmount:.18*loose+release,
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
  const tempo=.28+.72*Math.sqrt(clamp(power/(driver?1:.97),0,1.12))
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
    const rest=height+(driver?(height>.039?.031:.004):0)
    const addressZ=driver?.277:z
    const addressY=(rest+Math.sqrt(length*length-x*x-(reach-addressZ)**2))/scale
    grip.x-=(driver?.009:.0011)*weight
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
    palm(sign,point){
      point.addScaledVector(shaft,slide*(sign>0?1:1-release))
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

export function swingPose(time, club, type, power=1, height=.054, tapIn=false) {
  if(type==='Splash')return splashPose(time*30,height,power)
  if(type==='Chip')return chipPose(time*30,height,power)
  if(club.index<=1&&type!=='Putt')return woodPose(time*30,power,height,club.index===0)
  const putt=type==='Putt'
  const t=time*30
  const iron=clamp((club.index-1)/10)
  const reach=putt?.47:.94-.264*iron-.131*smooth(.65,1,iron)
  const offset=putt?.79:1
  const behind=t<=0 ? smooth(0,-24,t) : smooth(0,20,t)
  const f=putt ? 0 : t*(1-.4*behind*Math.max(0,.97-power))
  if(club.index===11&&type==='Full')return wedgePose(f,height)
  const nineIron=!putt&&club.index===8&&type==='Full'
  const sample=nineIron?interpolate(f,nine):null
  const pose=interpolate(sample?sample[1]:CONTACT+f)
  let [,x,y,z,hip,chest,tilt,roll,gx,gy,gz,sx,sy,sz]=pose
  const neutral=opening[0]
  const back=smooth(0,-9,t)*smooth(-25,-14,t)
  const through=smooth(0,11,t)
  if (putt) {
    const arc=tapIn?.034:.106+.29*power
    const takeaway=smooth(-21,-9,t)
    const down=smooth(-9,0,t)
    const follow=smooth(0,8,t)
    const travel=follow-takeaway*(1-down)
    const phase=travel*arc
    x=phase*.028
    y=.941
    z=-.05
    hip=phase*3
    chest=phase*8
    tilt=37
    roll=phase*21
    gx=.57*Math.sin(phase)
    gy=.726+.52*(1-Math.cos(phase))
    gz=.28-.084*(1-Math.cos(phase))
    sx=Math.sin(phase)
    sy=-Math.cos(phase)
    sz=.26-.31*phase*phase
  }
  // Side bend is sustained through the finish as the player watches the ball.
  if(!putt){
    tilt+=smooth(4,15,t)*19-smooth(70,118,t)*9
    gy-=smooth(6,13,t)*.044*(1-smooth(16,32,t))
    gx+=smooth(5,13,t)*.18*(1-smooth(68,95,t))
    gz-=smooth(5,13,t)*.045*(1-smooth(68,95,t))
  }
  if(sample){
    gx=sample[2];gy=sample[3];gz=sample[4]
    sx=sample[5];sy=sample[6];sz=sample[7]
    z+=.042+.116*smooth(1,19,t)*(1-smooth(69,105,t))+.06*smooth(83,129,t)
    const stand=smooth(47,83,t)
    tilt+=(1-tilt)*stand
    chest+=(86-chest)*stand
    roll*=1-.97*stand
  }
  const pitch=putt?0:iron*5
  const grip=vector(gx,gy,gz)
  const address=vector(neutral[8],neutral[9],neutral[10])
  const target=vector(0,height/.906,reach)
  const shaft=vector(sx,sy,sz).normalize()
  const shaftLength=nineIron?vector(.0786,.7831,.4102).distanceTo(target):putt ? vector(0,.726,.28).distanceTo(target) : address.distanceTo(target)
  const contact=1-smooth(0,putt?1.5:.28,Math.abs(t))
  if(nineIron&&t<=-16.5)shaft.copy(target).sub(grip).normalize()
  else if (t<-19&&!putt&&!nineIron)shaft.lerp(target.clone().sub(address).normalize(),smooth(-19,-26,t)).normalize()

  shaft.lerp(target.clone().sub(grip).normalize(),contact).normalize()
  if (!putt&&!nineIron)grip.y+=.003*Math.sin(t*.09)*(1-back)*(1-through)
  const pelvis=vector(x,y-.018,z-.012)
  const torsoQ=rotation(tilt+pitch+1,chest,roll+2*back)
  const hipQ=rotation(7,hip,0)
  const looking=putt ? .28*smooth(4,19,t) : smooth(3,15,t)
  const headQ=rotation((putt?53:47+pitch)*(1-looking)+looking*19,looking*94-back*9,0)
  if(nineIron)headQ.slerp(rotation(5,86,0),smooth(45,86,t))
  const neckQ=torsoQ.clone().slerp(headQ,.51)
  return {pelvis,hipQ,torsoQ,neckQ,headQ,grip,shaft,shaftLength,reach,
    // A tap-in is played off the lead leg, with the other foot stepped
    // away from the ball so the knee stays clear of the putting stroke.
    step:tapIn?(sign,ankle,q)=>{
      if(sign>0)return
      ankle.z-=.304
      ankle.x+=.08
      q.multiply(rotation(.6,-15,0))
    }:undefined,
    stance:offset*(.305-.06*iron),heel:putt?0:.58*smooth(-4,0,t)+.42*smooth(0,10,t),
    release:putt?0:nineIron?smooth(48,64,t):smooth(155,178,t),chest,follow:through,back}
}

// A two-link chain with an explicit bend plane prevents elbow/knee flipping.
export function jointBetween(start,end,pole,a,b,twist=0) {
  const dir=end.clone().sub(start)
  const d=Math.max(.001,dir.length())
  dir.divideScalar(d)
  const along=clamp((d*d+a*a-b*b)/(2*d),0,d)
  const height=Math.sqrt(Math.max(.00009,a*a-along*along))
  pole.addScaledVector(dir,-dir.dot(pole)).normalize()
  if(twist)pole.applyAxisAngle(dir,twist)
  return pole.multiplyScalar(height)
    .addScaledVector(dir,along).add(start)
}
