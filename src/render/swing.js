import { Euler,Quaternion,Vector3 } from 'three'
import { clamp, smooth } from '../game/physics.js'
import { CONTACT } from '../game/round.js'

// Opening 3 wood. +X points downrange and +Z runs from the feet to the ball.
// Frame, pelvis XYZ, hip/chest yaw, tilt, roll, grip XYZ, shaft direction.
// Grip and club head positions use rays through the measured screen positions
// at 640x360. Depth and occluded poses are inferred from reach and club length.
const keys=[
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

function interpolate(f) {
  const i=Math.max(1,keys.findIndex(k=>k[0]>=clamp(f,keys[0][0],keys.at(-1)[0])))
  const a=keys[Math.max(i-2,0)], b=keys[i-1], c=keys[i], d=keys[Math.min(i+1,keys.length-1)]
  const dt=c[0]-b[0],t=clamp((f-b[0])/dt)
  return b.map((v,j)=>{
    const m0=dt*(c[j]-a[j])/(c[0]-a[0]),m1=dt*(d[j]-v)/(d[0]-b[0])
    return v+(c[j]-v)*t*t*(3-2*t)+t*(1-t)*((1-t)*m0-t*m1)
  })
}

export function swingPose(time, club, type, power=1, height=.054, tapIn=false) {
  const putt=type==='Putt', short=putt||type==='Chip'
  const t=time*30
  const iron=clamp((club.index-1)/10)
  const reach=putt?.47:.94-.264*iron-.131*smooth(.65,1,iron)
  const offset=putt?.79:1
  const behind=t<=0 ? smooth(0,-24,t) : smooth(0,20,t)
  const f=short ? 0 : t*(1-.4*behind*Math.max(0,.97-power))
  const pose=interpolate(CONTACT+f)
  let [,x,y,z,hip,chest,tilt,roll,gx,gy,gz,sx,sy,sz]=pose
  const neutral=keys[0]
  const back=smooth(0,-9,t)*smooth(-25,-14,t)
  const through=smooth(0,11,t)
  if (short) {
    const arc=tapIn?.034:putt ? .106+.29*power : .28+.57*power
    const takeaway=putt ? smooth(-21,-9,t) : smooth(-16,-4.3,t)
    const down=putt ? smooth(-9,0,t) : smooth(-4.3,0,t)
    const follow=putt ? smooth(0,8,t) : smooth(0,9,t)
    const travel=follow-takeaway*(1-down)
    const phase=travel*arc
    x=phase*.028
    y=.941
    z=-.05
    hip=phase*(putt?3:22)
    chest=phase*(putt?8:42)
    tilt=putt?37:34
    roll=phase*(putt?21:17)
    gx=(putt?.57:.46)*Math.sin(phase)
    gy=.726+.52*(1-Math.cos(phase))
    gz=.28-.084*(1-Math.cos(phase))
    const hinge=phase*(putt?1:1.76)
    sx=Math.sin(hinge)
    sy=-Math.cos(hinge)
    sz=(putt?.26:.37)-.31*phase*phase
  }
  // Side bend is sustained through the finish as the player watches the ball.
  if(!short){
    tilt+=smooth(4,15,t)*19-smooth(70,118,t)*9
    gy-=smooth(6,13,t)*.044*(1-smooth(16,32,t))
    gx+=smooth(5,13,t)*.18*(1-smooth(68,95,t))
    gz-=smooth(5,13,t)*.045*(1-smooth(68,95,t))
  }
  const pitch=short?0:iron*5
  const grip=vector(gx,gy,gz)
  const address=vector(neutral[8],neutral[9],neutral[10])
  const target=vector(0,height/.906,reach)
  const shaft=vector(sx,sy,sz).normalize()
  const shaftLength=short ? vector(0,.726,.28).distanceTo(target) : address.distanceTo(target)
  const contact=1-smooth(0,short?1.5:.28,Math.abs(t))
  if (t<-19&&!short)shaft.lerp(target.clone().sub(address).normalize(),smooth(-19,-26,t)).normalize()

  shaft.lerp(target.clone().sub(grip).normalize(),contact).normalize()
  if (!short)grip.y+=.003*Math.sin(t*.09)*(1-back)*(1-through)
  const pelvis=vector(x,y-.018,z-.012)
  const torsoQ=rotation(tilt+pitch+1,chest,roll+2*back)
  const hipQ=rotation(7,hip,0)
  const looking=putt ? .28*smooth(4,19,t) : smooth(3,15,t)
  const headQ=rotation((putt?53:47+pitch)*(1-looking)+looking*19,looking*94-back*9,0)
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
    stance:offset*(.305-.06*iron),heel:short?0:.58*smooth(-4,0,t)+.42*smooth(0,10,t),
    release:short?0:smooth(155,178,t),chest,follow:through,back}
}

// A two-link chain with an explicit bend plane prevents elbow/knee flipping.
export function jointBetween(start,end,pole,a,b) {
  const dir=end.clone().sub(start)
  const d=Math.max(.001,dir.length())
  dir.divideScalar(d)
  const along=clamp((d*d+a*a-b*b)/(2*d),0,d)
  const height=Math.sqrt(Math.max(.00009,a*a-along*along))
  return pole.addScaledVector(dir,-dir.dot(pole)).normalize().multiplyScalar(height)
    .addScaledVector(dir,along).add(start)
}
