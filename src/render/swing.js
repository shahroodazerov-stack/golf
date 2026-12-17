import { Euler,Quaternion,Vector3 } from 'three'
import { clamp, smooth } from '../game/physics.js'

// Time in 30 fps reference frames relative to impact (frame 499).
// Local frame: +X toward the hole, +Y up, +Z from feet toward the ball.
// Entries are pelvis translation, hip/chest yaw, spine tilt, roll, grip, shaft direction.
const keys=[
  [-26,0,.946,-.055, 0,0,30,0,   .018,.73,.31,   0,-.72,.69],
  [-22,-.01,.942,-.05,-7,-18,30,-1,  -.196,.727,.298, -.50,-.658,.54],
  [-19,-.034,.936,-.06,-16,-39,31,-4, -.404,.78,.26, -.737,-.56,.392],
  [-16,-.054,.936,-.067,-27,-59,31,-7, -.57,1.08,.15, -.76,.52,-.36],
  [-13,-.054,.94,-.076,-38,-81,32,-10, -.502,1.424,.023, -.29,.68,-.26],
  [-10,-.04,.941,-.072,-44,-95,32,-10, -.446,1.617,-.057, .962,.24,.09],
  [-8,-.018,.937,-.07,-40,-99,33,-10, -.438,1.636,-.074, .99,.02,.055],
  [-7,.006,.93,-.069,-31,-97,34,-9, -.426,1.603,-.058, .993,.02,.018],
  [-5,.048,.91,-.064,-11,-79,35,-6, -.46,1.476,-.025, .43,.86,-.25],
  [-4,.074,.899,-.058,4,-58,34,-6, -.446,1.267,.069, -.64,.68,-.18],
  [-3,.092,.897,-.049,15,-38,34,-3, -.443,1.07,.13, -.81,.41,-.37],
  [-2,.11,.903,-.038,24,-20,34,0, -.232,.834,.296, -.95,-.006,-.05],
  [-1,.125,.921,-.034,32,-1,32,5, -.094,.744,.322, -.4,-.65,.618],
  [0,.136,.944,-.035,39,14,30,8, .071,.73,.31, -.07,-.72,.69],
  [1,.142,.947,-.037,44,31,29,12, .293,.753,.306, .658,-.59,.47],
  [2,.15,.951,-.043,51,47,27,13, .532,.925,.221, .982,.04,-.2],
  [3,.156,.949,-.048,55,61,23,12, .639,1.151,.088, .574,.5,-.645],
  [4,.167,.944,-.058,61,75,19,10, .669,1.4,-.093, .112,.55,-.877],
  [6,.184,.945,-.063,71,93,13,7, .524,1.688,-.254, -.614,.31,-.72],
  [9,.208,.955,-.054,78,105,7,4, .236,1.766,-.27, -.985,.08,-.072],
  [14,.233,.964,-.046,86,112,2,3, .102,1.737,-.257, -.858,-.289,.431],
  [25,.254,.968,-.04,90,117,-3,1, .075,1.69,-.249, -.535,-.382,.76],
  [60,.25,.966,-.04,90,114,-3,1, .081,1.67,-.25, -.536,-.396,.747],
  [86,.23,.96,-.046,78,95,-2,0, .29,1.63,-.25, -.552,-.25,.77],
  [100,.219,.956,-.045,68,83,1,0, .548,1.453,-.18, -.53,.84,.07],
  [117,.184,.942,-.049,60,72,3,0, .55,1.171,-.069, .05,.988,-.08],
  [150,.139,.946,-.04,55,71,2,0, .49,1.028,-.046, .34,.94,-.12]
]
const rad=Math.PI/180
const vector=(...args)=>new Vector3(...args)
const rotation=(x,y,z)=>new Quaternion().setFromEuler(new Euler(x*rad,y*rad,z*rad,'XYZ'))

function interpolate(f) {
  const i=Math.max(1,keys.findIndex(k=>k[0]>=clamp(f,-26,150)))
  const a=keys[Math.max(i-2,0)], b=keys[i-1], c=keys[i], d=keys[Math.min(i+1,keys.length-1)]
  const dt=c[0]-b[0],t=clamp((f-b[0])/dt)
  return b.map((v,j)=>{
    const m0=dt*(c[j]-a[j])/(c[0]-a[0]),m1=dt*(d[j]-v)/(d[0]-b[0])
    return v+(c[j]-v)*t*t*(3-2*t)+t*(1-t)*((1-t)*m0-t*m1)
  })
}

export function swingPose(time, club, type, power=1, height=.054) {
  const putt=type==='Putt', short=putt||type==='Chip'
  const t=time*30
  const iron=clamp((club.index-1)/10)
  const reach=putt?.57:.958-.282*iron
  const offset=putt?.79:1
  const behind=t<=0 ? smooth(0,-24,t) : smooth(0,20,t)
  const f=short ? 0 : t*(1-.4*behind*(1-power))
  const pose=interpolate(f)
  let [,x,y,z,hip,chest,tilt,roll,gx,gy,gz,sx,sy,sz]=pose
  const neutral=interpolate(-26)
  const back=smooth(0,-9,t)
  const through=smooth(0,11,t)
  if (short) {
    const arc=(putt?.15+.32*power:.35+.66*power)
    const travel=t<0 ? -Math.sin(clamp(-t/13)*Math.PI/2)*smooth(-26,-14,t) : Math.sin(clamp(t/15)*Math.PI/2)
    const phase=travel*arc
    x=phase*.034
    y=.941
    z=-.05
    hip=phase*6
    chest=phase*16
    tilt=putt?39:33
    roll=phase*35
    gx=.61*Math.sin(phase)
    gy=.726+.56*(1-Math.cos(phase))
    gz=.315
    sx=Math.sin(phase)*(putt?.92:1.12)
    sy=-Math.cos(phase)
    sz=putt?.36:.51
  }
  const pitch=short?0:iron*5
  const grip=vector(gx,gy,gz)
  const address=vector(neutral[8],neutral[9],neutral[10])
  const target=vector(0,height/.906,reach)
  const shaft=vector(sx,sy,sz).normalize()
  const shaftLength=short ? vector(0,.726,.315).distanceTo(target) : address.distanceTo(target)
  const contact=1-smooth(0,short?4:1.15,Math.abs(t))
  if (t<-19&&!short)shaft.lerp(target.clone().sub(address).normalize(),smooth(-19,-26,t)).normalize()
  if(!short && t<-20)shaft.z-=.095*smooth(-20,-25,t)
  shaft.lerp(target.clone().sub(grip).normalize(),contact).normalize()
  if (!short)grip.y+=.003*Math.sin(t*.09)*(1-back)*(1-through)
  const pelvis=vector(x,y-.018,z-.012)
  const torsoQ=rotation(tilt+pitch+1,chest,roll+2*back)
  const hipQ=rotation(7,hip,0)
  const looking=smooth(3,22,t)
  const headQ=rotation((putt?53:47+pitch)*(1-looking),looking*85-back*9,0)
  const neckQ=torsoQ.clone().slerp(headQ,.51)
  return {pelvis,hipQ,torsoQ,neckQ,headQ,grip,shaft,shaftLength,reach,
    stance:offset*(.305-.06*iron),heel:short?0:smooth(-5,11,t),
    release:short?0:smooth(84,110,t),chest,follow:through,back}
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
