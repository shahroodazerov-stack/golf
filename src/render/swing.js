import { Euler,Quaternion,Vector3 } from 'three'
import { clamp, smooth, RADIUS } from '../game/physics.js'
import { chipClub, chipImpact, chipBody, shortChip } from './chip.js'
import { wedgeBody, wedgeClub } from './wedge.js'
import { CONTACT } from '../game/round.js'

// Opening 3 wood. +X points downrange and +Z runs from the feet to the ball.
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
// Grip and shaft during the opening three-wood finish. The club
// stays behind the neck until the hands start to drop, then pivots
// upright in front of the body and falls to the left of the legs.
const woodFinish=[
  [505,.4430,1.7324,-.1554,-.9499,.2777,.1431],
  [506,.3280,1.7377,-.1114,-.7698,-.3930,.5029],
  [507,.2495,1.7210,-.0686,-.4945,-.5142,.7007],
  [509,.2353,1.6747,-.0389,-.3383,-.4178,.8432],
  [512,.2056,1.6694,-.0272,-.2929,-.3396,.8938],
  [516,.1737,1.6708,-.0340,-.3143,-.3164,.8950],
  [520,.1750,1.6654,-.0267,-.3028,-.3728,.8771],
  [527,.1771,1.6681,-.0333,-.2819,-.4103,.8673],
  [540,.1710,1.6676,-.0495,-.2641,-.4219,.8673],
  [557,.1668,1.6633,-.0615,-.2706,-.4239,.8644],
  [572,.1858,1.6796,-.0776,-.3043,-.4085,.8605],
  [576,.2043,1.6812,-.0900,-.3389,-.3727,.8638],
  [578,.2336,1.6894,-.1010,-.4207,-.3136,.8513],
  [580,.2586,1.6842,-.1122,-.5999,-.1655,.7828],
  [581,.3006,1.6777,-.1197,-.6648,-.0480,.7454],
  [582,.3438,1.6709,-.1358,-.7305,.0521,.6810],
  [583,.3988,1.6644,-.1459,-.7660,.1625,.6219],
  [584,.4554,1.6483,-.1564,-.7861,.2604,.5605],
  [585,.5121,1.6316,-.1581,-.7807,.3629,.5087],
  [586,.5961,1.6051,-.1650,-.7477,.4852,.4534],
  [588,.6250,1.5685,-.1502,-.6502,.6797,.3395],
  [590,.6338,1.5117,-.1311,-.4573,.8590,.2299],
  [592,.6303,1.4603,-.1003,-.1700,.9806,.0971],
  [594,.5755,1.4140,-.0603,-.1577,.9868,.0381],
  [597,.5459,1.3626,-.0259,-.1563,.9876,-.0127],
  [600,.5368,1.3103,-.0043,-.1503,.9876,-.0460],
  [605,.5477,1.2502,-.0093,-.1342,.9901,-.0408],
  [610,.5539,1.2343,-.0223,-.1241,.9921,-.0179],
  [620,.5259,1.2079,-.0161,-.1073,.9940,.0220],
  [634,.4753,1.1913,-.0112,-.0917,.9939,.0617],
  [640,.4600,1.1754,-.0117,-.0817,.9929,.0859],
  [643,.4744,1.1386,-.0128,-.0652,.9954,.0697],
  [646,.4684,1.0995,-.0182,.6303,.7676,-.1163],
  [649,.4400,1.0521,-.0275,.9644,-.0244,-.2632],
  [652,.4219,.9944,-.0471,.6326,-.7301,-.2583],
  [655,.4117,.9266,-.0596,.2852,-.9281,-.2395],
  [658,.4031,.8775,-.0723,-.0263,-.9644,-.2631],
]
// Body-space adjustment from the two shoulder, hip, knee and elbow
// tracks. Frame, pelvis offset, chest rotation vector, neck pitch and
// twist of the two arm and two leg bend planes. Angles are radians.
const woodBody=[
  [473,0.009,-0.001,0.05,-0.13,0.138,-0.042,0.08,0.27,-0.204,0.127,0.347],
  [477,0.008,-0.002,0.056,-0.147,0.179,-0.036,0.067,0.17,-0.227,0.128,0.411],
  [482,0,-0.002,0.061,-0.207,0.066,-0.056,0.053,0.037,0.152,0.076,0.383],
  [487,0.028,-0.008,0.057,-0.235,-0.172,-0.119,0.087,-0.114,0.128,0.056,0.188],
  [491,0.038,-0.013,0.051,-0.235,-0.213,-0.148,0.139,-0.266,0.254,0.045,0.174],
  [494,0.038,-0.006,0.035,-0.219,-0.173,-0.103,0.192,-0.221,0.598,0.09,0.22],
  [496,0.036,0.01,0.012,-0.162,-0.111,-0.061,0.247,0.092,0.688,0.277,0.184],
  [498,0.021,0.005,0.016,-0.191,-0.195,-0.046,0.294,0.406,0.541,0.438,0.112],
  [500,0.02,-0.013,0.026,-0.22,-0.275,-0.009,0.243,0.398,0.172,0.299,0.127],
  [502,0.039,-0.039,0.04,-0.148,-0.154,-0.015,0.174,0.114,0.048,0.182,0.017],
  [504,0.036,-0.052,0.062,-0.032,0.103,-0.042,0.138,-0.376,0.069,0.122,-0.183],
  [506,0.031,-0.05,0.053,0.05,0.187,-0.03,0.079,-0.517,0.08,0.1,-0.238],
  [510,0.035,-0.035,0.018,0.071,0.243,0.015,-0.004,-0.468,0.154,0.066,-0.142],
  [516,0.029,-0.028,0.006,0.051,0.301,0.032,-0.035,-0.445,0.01,0.057,-0.072],
  [530,0.019,-0.018,0.008,0.01,0.245,0.057,-0.049,-0.483,-0.246,0.101,-0.059],
  [550,0.02,-0.013,0.006,-0.007,0.22,0.059,-0.054,-0.509,-0.261,0.112,-0.087],
  [570,0.026,-0.013,0,-0.022,0.219,0.051,-0.051,-0.554,-0.214,0.089,-0.128],
  [580,0.031,-0.015,-0.006,-0.03,0.247,0.031,-0.041,-0.589,-0.081,0.054,-0.155],
  [590,0.025,-0.012,-0.013,-0.012,0.277,0.016,-0.024,-0.636,0.261,0.025,-0.172],
  [600,0.02,-0.005,-0.014,0.006,0.039,0.031,0.004,-0.732,0.335,0.02,-0.157],
  [610,0.018,-0.003,-0.009,0.001,-0.063,0.042,0.015,-0.75,0.389,0.013,-0.163],
  [630,0.012,-0.005,-0.001,-0.011,-0.114,0.06,0.023,-0.77,0.461,0.001,-0.174],
  [650,-0.003,-0.012,0.004,-0.02,-0.131,0.084,0.024,-0.791,0.412,0.012,-0.185],
  [658,-0.007,-0.017,0.001,-0.022,-0.126,0.089,0.018,-0.795,0.299,0.032,-0.183]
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

export function swingPose(time, club, type, power=1, height=.054, tapIn=false) {
  if(type==='Splash')return splashPose(time*30,height,power)
  if(type==='Chip')return chipPose(time*30,height,power)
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
  if(!putt&&club.index===1&&t>5){
    const weight=smooth(5,9,t)
    const hold=smooth(5,13,t)
    const lower=smooth(83,122,t)
    const [,wx,wy,wz,ax,ay,az]=interpolate(CONTACT+t,woodFinish)
    gx+=(wx-gx)*weight
    gy+=(wy-gy)*weight
    gz+=(wz-gz)*weight
    sx+=(ax-sx)*weight
    sy+=(ay-sy)*weight
    sz+=(az-sz)*weight
    z+=.091*hold-.017*lower
    y-=.042*hold+.061*lower
    tilt-=hold*7.49-1.61*lower
    chest-=hold*7.2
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
  let bends
  if(!putt&&club.index===1){
    const [,px,py,pz,rx,ry,rz,pitch,...planes]=interpolate(CONTACT+t,woodBody)
    const delta=vector(rx,ry,rz)
    const angle=delta.length()
    pelvis.add(vector(px,py,pz))
    torsoQ.premultiply(new Quaternion().setFromAxisAngle(delta.normalize(),angle))
    neckQ.premultiply(new Quaternion().setFromAxisAngle(vector(1,0,0),pitch))
    bends=planes
  }
  return {pelvis,hipQ,torsoQ,neckQ,headQ,grip,shaft,shaftLength,reach,bends,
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
