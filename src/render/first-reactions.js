import { Euler, Quaternion, Vector3 } from 'three'
import { smooth } from '../game/physics.js'
import { interpolate } from './swing.js'

const V=(...xyz)=>new Vector3(...xyz)
const rad=Math.PI/180
const Q=(x,y,z)=>new Quaternion().setFromEuler(new Euler(x*rad,y*rad,z*rad,'YXZ'))
const up=V(0,1,0)
const size=.93

export function isFirstReaction(frame){
  return frame>=2124&&frame<2273||frame>=2485&&frame<2600
}

// The close shot in the shade starts with his eyes shut. The head drops,
// rolls toward the left shoulder and comes back up ahead of the chest.
// Frame, framing of the shoulder midpoint in 640 x 360, pixels per metre
// of the rig, then pitch, yaw, roll for chest, neck and head in degrees.
const nod=[
  [2124,318,237,569, 7,11,-1, -2,4,6, -6,10,6],
  [2137,306,240,568, 6.6,10.5,1, 0,5,7, -2.5,6,9],
  [2140,301,242,568, 6,10.5,2.2, 5,6,6, 4.6,4,6.4],
  [2144,295,245,567, 5.2,10.6,3.6, 13,8,3.6, 19.5,1,.3],
  [2148,290,246,566, 4.9,11,4.8, 17,10,1.7, 24.5,.6,-4.7],
  [2154,287,244,566, 5,12,6.3, 20,12,.5, 27.4,3,-7.1],
  [2160,288,243,566, 5.5,14,7.8, 21,13,1, 29.4,8,-2.3],
  [2166,295,243,567, 5.8,16,8.9, 22,13,2, 30,14,4.5],
  [2173,306,241,567, 6,17,9.1, 22,14,1.6, 29,19,8.3],
  [2179,319,237,568, 6,17,7.5, 21,15,-2, 28,21,5],
  [2186,336,231,569, 6.3,16,3.8, 17,17,-8, 24,17,-6],
  [2190,333,229,569, 6.5,15,1.4, 14,17,-12, 21,13,-12.6],
  [2195,327,227,570, 7,13,-1.5, 11,16,-15, 16,10,-18],
  [2200,325,227,570, 7.6,10.5,-4, 8,15,-18, 11.4,8,-19],
  [2205,324,227,571, 8.3,8.6,-5.8, 5,14,-19, 6.8,7.5,-17.5],
  [2213,322,229,571, 9.3,6.7,-7.5, 1,13,-18, .2,9,-16],
  [2220,314,229,571, 9.5,6.6,-8, -1,12,-16, -3.4,12,-14],
  [2228,298,226,571, 9,8,-7, -3.5,12,-12, -6,14,-8],
  [2236,283,227,571, 8.3,11,-5, -6,11,-5, -8,13,-1],
  [2242,281,228,570, 8,13,-4, -7,10,0, -8.4,11,4],
  [2250,286,230,570, 7.8,14,-3, -7,10,4, -8.4,8,6],
  [2256,296,232,571, 7.7,14,-2, -6,10,6, -9,8,5],
  [2273,314,235,572, 7.5,13,1, -3,11,5, -7,10,3]
]

// Pan measured on the windows and the fork in the foreground tree.
const bank=[
  [2124,-2,0],[2137,1,0],[2147,14,-4],[2161,43,-13],[2176,57,-20],
  [2182,56,-21],[2186,49,-21],[2192,16,-20],[2201,-26,-19],
  [2211,-49,-18],[2225,-64,-16],[2236,-58,-12],[2244,-37,-9],
  [2256,-17,-6],[2273,-8,-4]
]

function upperBody(frame,track){
  const [,x,y,scale,tx,ty,tz,nx,ny,nz,hx,hy,hz,hip,bank]=interpolate(frame,track)
  return {
    x,y,magnification:scale,scale:V(size,size,size),
    torsoQ:Q(tx,ty,tz),neckQ:Q(nx,ny,nz),headQ:Q(hx,hy,hz),
    hipQ:hip==null?null:Q(9*(1-smooth(2498,2538,frame)),hip,bank),
    reach:0,stance:.111,heel:0,release:0,back:0,follow:0
  }
}

// A step lasts one unit of phase. During stance, foot speed relative to
// the hips cancels the speed of travel. Lift and swing ease at toe-off.
function walk(p,c,phase,stride,heading){
  const walkQ=new Quaternion().setFromAxisAngle(up,heading-p.yaw)
  p.origin.addScaledVector(V(0,0,1).applyAxisAngle(up,heading),stride*size*phase)
  p.origin.y=c.height(p.origin.x,p.origin.z)
  const footfall=Math.sin(phase*Math.PI)
  p.pelvis=V(.026*footfall,.931+.013*footfall*footfall,0).applyQuaternion(walkQ)
  p.hipQ??=walkQ.clone().multiply(Q(2,-7*Math.cos(phase*Math.PI),-2.2*footfall))
  p.step=(sign,ankle,q)=>{
    const u=(phase+(sign<0?1:0))%2
    const lift=u>1?footfall*footfall:0
    ankle.z=stride*(.5-u+2*smooth(1,2,u))
    ankle.applyQuaternion(walkQ)
    const ground=ankle.clone().multiplyScalar(size).applyAxisAngle(up,p.yaw).add(p.origin)
    ankle.y+=(c.height(ground.x,ground.z)-p.origin.y)/size+.096*lift
    q.premultiply(walkQ).multiply(Q((1.64-u)*42*lift,0,0))
  }
}

function carry(p,left,right,shaft,length,slide=0,twist=0){
  p.shaft=shaft.normalize()
  p.grip=left.clone().addScaledVector(p.shaft,-slide)
  p.shaftLength=length
  p.palm=(sign,hand)=>hand.copy(sign>0?left:right)
  // Use a fixed transverse axis when the shaft passes vertically down.
  p.clubQ=shaftFrame(p.shaft,twist)
}

function shaftFrame(shaft,twist){
  return new Quaternion().setFromUnitVectors(V(0,0,1),shaft)
    .multiply(new Quaternion().setFromEuler(new Euler(Math.PI/2,twist*rad,0)))
}

function afterChip(r,frame){
  const p=upperBody(frame,nod)
  const lower=smooth(2140,2150,frame)*(1-smooth(2185,2210,frame))
  p.headQ.multiply(Q(5.3+4.1*lower,0,0))
  p.torsoQ.multiply(Q(-2,0,0))
  p.y-=2.2
  const [,pan,tilt]=interpolate(frame,bank)
  const focal=2110
  const wall=V(9,0,-311)
  p.origin=r.origin.clone().addScaledVector(V(Math.cos(r.aim),0,Math.sin(r.aim)),-.558)
  const base=Math.atan2(p.origin.x-wall.x,p.origin.z-wall.z)
  p.yaw=base+pan/focal
  p.pitch=.078+tilt/focal
  p.focal=focal
  const phase=(frame-2124)/24
  walk(p,r.course,phase,.344,base+.20)
  const swing=Math.cos(phase*Math.PI)
  function hand(sign){
    const shoulder=V(sign*.197251,.481484,.015672).applyQuaternion(p.torsoQ).add(p.pelvis)
    return shoulder.add(V(sign*.122-.013,-.638,.073-.143*sign*swing))
  }
  carry(p,hand(1),hand(-1),V(.34,-.47+.14*swing,-.82),.83)
  p.pole=(sign,pole)=>pole.set(sign*.39,-.18,-1)
  p.relaxed=true
  p.hand=(sign,q)=>{if(sign<0)q.copy(Q(86-13*swing,0,90))}
  p.blink=1-smooth(2208,2211.6,frame)
  p.gazePitch=.18*smooth(2208,2235,frame)
  p.gazeYaw=.07*smooth(2208,2218,frame)
  p.jawOpen=.065*smooth(2196,2209,frame)*(1-smooth(2224,2238,frame))
  return p
}

// Par save. The chest turns as the right forearm comes up, and the
// player uncurls out of the putt before turning to walk down the line.
// The last two columns add hip yaw and roll to the upper body track.
const rise=[
  [2494, 385.7,135.9,449.4, 40.2,-86.7,12.6, 50.6,-67.6,29, 42,-50.6,30.2, -97.6,1.6],
  [2498, 387.2,138.6,451, 40.6,-82.7,14.7, 50.4,-66.2,29.4, 42.4,-50.1,30, -94,2.1],
  [2501, 387.8,140.6,452.3, 40.9,-79.4,16.3, 50,-65,29.6, 42.3,-49.6,29.7, -91,2.5],
  [2506, 386.8,138.9,454.6, 40.6,-73.5,18.3, 48,-62.4,29.5, 40.7,-48.2,28.7, -85.4,3.2],
  [2512, 382.6,131.3,457.4, 38.1,-66.1,19.3, 43.3,-58.4,28.2, 36.1,-45.4,26.3, -77.4,4],
  [2518, 377.3,117.8,460, 32.6,-58.1,18.4, 36.3,-53.5,25.8, 29.3,-41.2,22.6, -67.9,4.9],
  [2524, 368.5,116,461.8, 25,-49.8,16.4, 29,-48.3,22.8, 23.4,-36.3,18, -57.1,5.7],
  [2529, 358.6,120.5,462.7, 18.4,-43.2,14.5, 23.8,-44.3,20.4, 20.8,-32.8,14.7, -47.6,6.1],
  [2533, 346.9,123.6,463, 13.9,-39.2,12.4, 19.8,-41.1,18.2, 19.1,-30.5,12.3, -40.2,6],
  [2535, 339.1,128.7,462.9, 12.4,-37.7,11.1, 18.1,-39.6,17, 18.4,-29.7,11.4, -36.8,5.8],
  [2538, 327.1,143.4,462.5, 11.1,-36,8.9, 15.7,-37.5,15.1, 17.5,-29,10.5, -32.2,5.1],
  [2541, 316.4,160.4,461.9, 10.5,-34.8,6.7, 13.7,-35.5,13.1, 16.8,-28.5,9.6, -28.2,4.4],
  [2545, 308.2,165.1,460.7, 9.5,-33,4.4, 11.4,-33.1,10.5, 15.9,-28.1,8.5, -24,3.4],
  [2549, 304.6,153.9,459.2, 8.3,-30.8,3.3, 10,-31.3,8.4, 15.6,-28.2,7.6, -21.2,2.5],
  [2553, 302.7,148.2,457.4, 7.3,-28.3,2.9, 9.6,-30.4,7.2, 16.2,-29.1,6.9, -20,1.9],
  [2556, 302.8,154,456, 6.8,-26.7,2.6, 9.8,-30.2,6.7, 17.1,-30,6.5, -20.1,1.6],
  [2560, 302.5,169,454, 6.5,-25.5,2, 10.4,-30.5,6.5, 18.4,-31.4,6.1, -21.3,1.4],
  [2564, 301.2,179.2,452.1, 6.3,-25.2,1.5, 11.1,-31.1,6.6, 19.4,-32.9,5.8, -23.3,1.2],
  [2566, 300.8,176.7,451.1, 6.2,-25.3,1.3, 11.5,-31.6,6.8, 19.7,-33.6,5.8, -24.4,1.2],
  [2569, 300.9,167.1,449.8, 6.2,-25.8,1, 12,-32.6,7.2, 19.9,-34.8,6, -26,1.2],
  [2573, 301.8,160,448.1, 6.4,-26.9,.6, 12.8,-34.1,8, 20.3,-36.4,6.5, -28,1.1],
  [2576, 302.7,161.4,446.8, 6.7,-28,.4, 13.4,-35.4,8.7, 20.6,-37.6,7.1, -29.2,1.1],
  [2580, 303.6,171.8,445.2, 7.2,-29.8,.4, 14.3,-37.1,9.7, 21.3,-39.1,7.9, -30.6,1],
  [2584, 304.7,182.1,443.6, 7.6,-31.7,.6, 15.2,-38.7,10.7, 21.9,-40.4,8.7, -31.8,1]
]

// Hand centres relative to the shoulder midpoint, followed by the
// rotation of each elbow about the shoulder-to-wrist line.
const arms=[
  [2491, -.073,-.482,.33, 63, -.004,-.617,-.077, -51],
  [2494, -.057,-.462,.315, 62, -.105,-.569,-.092, -37],
  [2496, -.04,-.443,.304, 63, -.193,-.474,-.103, -27],
  [2498, -.018,-.414,.293, 62, -.241,-.358,-.116, -20],
  [2500, .005,-.392,.286, 62, -.245,-.252,-.126, -15],
  [2502, .027,-.382,.285, 61, -.248,-.24,-.131, -14],
  [2504, .047,-.38,.287, 61, -.255,-.266,-.129, -15],
  [2507, .073,-.38,.288, 60, -.255,-.256,-.119, -16],
  [2512, .106,-.383,.287, 59, -.269,-.257,-.092, -21],
  [2518, .143,-.389,.282, 56, -.284,-.264,-.042, -27],
  [2524, .149,-.373,.275, 49, -.282,-.265,.027, -38],
  [2529, .16,-.35,.268, 44, -.281,-.238,.078, -43],
  [2531, .199,-.351,.265, 42, -.282,-.228,.094, -45],
  [2534, .27,-.372,.261, 41, -.277,-.214,.109, -50],
  [2536, .277,-.399,.255, 41, -.269,-.215,.112, -55],
  [2539, .246,-.437,.243, 41, -.252,-.242,.107, -67],
  [2542, .212,-.464,.235, 40, -.233,-.286,.095, -77],
  [2545, .175,-.472,.235, 38, -.212,-.335,.079, -84],
  [2549, .158,-.462,.248, 35, -.201,-.382,.06, -89],
  [2553, .173,-.433,.263, 29, -.212,-.412,.051, -90],
  [2556, .188,-.42,.268, 19, -.221,-.415,.055, -91],
  [2560, .19,-.416,.261, 0, -.242,-.426,.063, -90],
  [2563, .178,-.384,.248, -18, -.251,-.437,.065, -90],
  [2565, .183,-.351,.24, -29, -.256,-.441,.065, -89],
  [2567, .211,-.362,.23, -39, -.256,-.442,.061, -88],
  [2569, .218,-.366,.219, -45, -.255,-.431,.055, -88],
  [2571, .223,-.401,.209, -48, -.251,-.419,.047, -87],
  [2573, .209,-.431,.204, -48, -.247,-.422,.033, -86],
  [2576, .144,-.439,.212, -43, -.23,-.442,.005, -86],
  [2580, .036,-.4,.238, -29, -.19,-.463,-.04, -85],
  [2584, -.03,-.418,.267, -12, -.165,-.469,-.094, -83],
  [2588, -.057,-.466,.297, 9, -.146,-.492,-.157, -78]
]

// Frame, sweep in the image plane, angle out towards the camera, blade
// roll, metres slid up the shaft, rotation of the hand and
// the offset along the shaft from its tracked point to the grip centre.
// The putter keeps its length as it slips through the open fingers.
const spin=[
  [2485, -91, 34, 17, -.046, -39, .015],
  [2493, -96, 35, 7.4242, -.046, -38, .0157],
  [2502, -89, 36, 2.1515, -.046, -25, .0165],
  [2510, -79, 34, -.4242, -.046, -13, .0173],
  [2518, -66, 28, -2, -.042, -2, .018],
  [2524, -54, 21, -4.5455, -.024, -5, .0277],
  [2529, -35, 16, -5, .011, -8, .0358],
  [2531, -27, 17.6, -13.3, .038, -11, .039],
  [2533, -12.25, 22.37, -23.37, .065, -14, .0348],
  [2534, -5.18, 24.75, -22.01, .0784, -15.9375, .0279],
  [2536, 4.28, 28.07, -21.04, .1034, -20.1481, .0224],
  [2539, 15.66, 29.91, -37.16, .1244, -25.1556, .0249],
  [2541, 19.04, 27.58, -43.27, .12, -26, .031],
  [2543, 18.17, 25.92, -44.75, .122, -23, .0336],
  [2545, 12.73, 24.13, -42.46, .129, -19, .0324],
  [2547, 4.17, 21.3, -44.06, .142, -9, .0293],
  [2550, -5.71, 18.42, -40.23, .185, 7, .0376],
  [2552, -.03, 17.46, -40.93, .22, 10, .0398],
  [2554, 8.58, 18.14, -43.59, .265, 8, .0442],
  [2556, 24.74, 21.14, -62.17, .315, 2, .0426],
  [2558, 39.48, 22.9, -77.23, .359, -7, .0389],
  [2559, 45.98, 22.56, -90.78, .3798, -11.6875, .0368],
  [2560, 51, 21.25, -113.78, .405, -16, .0388],
  [2562, 61.91, 16.67, -161.31, .484, -22, .0428],
  [2564, 75.66, 6.77, -208.88, .596, -29, .0516],
  [2565, 83.93, 4.26, -229.25, .6546, -32.3125, .045],
  [2566, 92, 2.72, -244.99, .705, -35, .0348],
  [2567, 98.78, 1.2, -256.5, .7356, -36.55, .0316],
  [2568, 102.17, .07, -265.96, .751, -37, .0434],
  [2570, 97.73, -.62, -279.52, .7506, -34.6222, .045],
  [2571, 94.29, -1.45, -286.92, .747, -34, .0438],
  [2574, 85.73, -5.24, -297.55, .7416, -36.24, .0418],
  [2576, 81.3, -7.21, -289.05, .739, -39, .0357],
  [2580, 76, -11.08, -280, .741, -48, .0354],
  [2584, 79.8, -12, -268, .738, -65, .04],
  [2590, 84.2, -13, -270, .733, -82, .04],
  [2600, 88.1, -13, -276, .745, -82, .04]
]

const gallery=[
  [2485,0,0],[2500,0,-2.5],[2510,0,-6.6],[2515,.5,-4.8],[2520,1,5],
  [2525,1.4,17.4],[2530,1.6,33],[2535,3.7,52],[2540,9,63],
  [2545,39,68],[2550,72,74],[2555,106,84],[2560,127,89],
  [2565,152,89],[2570,186,90],[2575,225,96],[2580,268,100],
  [2585,333,99],[2600,472,98]
]

function afterPutt(r,frame){
  const p=upperBody(frame,rise)
  const [,pan,tilt]=interpolate(frame,gallery)
  const focal=2150*(1-.24*Math.min(1,Math.max(0,(frame-2511)/74)))
  p.origin=r.origin.clone().addScaledVector(V(Math.cos(r.aim),0,Math.sin(r.aim)),-.47)
  const heading=Math.atan2(r.course.pin.x-p.origin.x,r.course.pin.z-p.origin.z)
  // Pan past the trees behind the gallery. The player still walks to
  // the cup when the putt begins at a different angle.
  const backdrop=V(72.2,0,-350)
  const base=Math.atan2(p.origin.x-backdrop.x,p.origin.z-backdrop.z)
  p.yaw=base+1.05*pan/focal
  p.pitch=.022+tilt/focal
  p.focal=focal
  // The long lens is nearly level with the bank. Pitch the actor out
  // of the capture plane to place the gallery behind his shoulders.
  const basis=Q(-.072/rad,0,0)
  p.torsoQ.premultiply(basis)
  p.neckQ.premultiply(basis)
  p.headQ.premultiply(basis)
  p.hipQ.multiply(Q(21*(1-smooth(2504,2538,frame)),0,0))
  const start=Math.max(0,(frame-2514)/20)
  const phase=start<1?start**3*(1-start*.5):start-.5
  walk(p,r.course,phase,.412,heading)

  const [,lx,ly,lz,el,rx,ry,rz,er]=interpolate(frame,arms)
  const center=V(0,.481484,.015672).applyQuaternion(p.torsoQ).add(p.pelvis)
  const left=V(lx,ly,lz).applyQuaternion(basis).add(center)
  const right=V(rx,ry,rz).applyQuaternion(basis).add(center)
  const [,sweep,pitch,roll,slide,handRoll,offset]=interpolate(frame,spin)
  const a=sweep*rad,b=pitch*rad
  const shaft=V(-Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b)).applyQuaternion(basis)
  carry(p,left,right,shaft,.82,slide,roll)
  p.gripOffset=offset
  p.bends=[el*rad,er*rad]
  p.pole=(sign,pole)=>{
    const shoulder=V(.197251*sign,0,0).applyQuaternion(p.torsoQ).add(center)
    const hand=sign>0?left:right
    pole.set(shoulder.y-hand.y,hand.x-shoulder.x,0)
  }
  const lift=smooth(2491,2501,frame)
  const release=smooth(2535,2560,frame)
  const turn=smooth(2510,2540,frame)
  const forearm=V(-.28-.66*lift+.85*turn,-.83+1.04*lift-.78*release,.49-.15*lift+.52*turn).normalize()
  p.hand=(sign,q)=>{
    if(sign>0)q.copy(shaftFrame(shaft,handRoll))
    else q.setFromUnitVectors(V(0,0,1),forearm).multiply(Q(0,0,-122+94*turn+66*release))
  }
  p.relaxAmount=.5*(1-smooth(2495,2511,frame))+.81*smooth(2543,2580,frame)
  p.relaxed=p.relaxAmount>.6
  p.leftRelaxAmount=.38*smooth(2523,2532,frame)*(1-smooth(2535,2542,frame))
    +.49*smooth(2547,2557,frame)*(1-smooth(2565,2570,frame))
  p.smile=.12+.46*smooth(2495,2512,frame)*(1-smooth(2524,2542,frame))
  p.jawOpen=.26*smooth(2500,2505,frame)*(1-smooth(2524,2535,frame))
  p.blink=smooth(2537,2539,frame)*(1-smooth(2540,2542,frame))
  p.gazePitch=.17-.12*smooth(2525,2550,frame)
  return p
}

export function firstReaction(r,frame){
  return frame<2273?afterChip(r,frame):afterPutt(r,frame)
}

export function firstReactionCamera(camera,r,frame){
  const p=firstReaction(r,frame)
  const center=V(0,.481484,.015672).applyQuaternion(p.torsoQ).add(p.pelvis)
    .multiply(p.scale).applyAxisAngle(up,p.yaw).add(p.origin)
  camera.fov=2*Math.atan(180/p.focal)/rad
  camera.rotation.set(p.pitch,p.yaw,0,'YXZ')
  const ray=V((p.x-320)/p.focal,(180-p.y)/p.focal,-1).applyQuaternion(camera.quaternion)
  camera.position.copy(center).addScaledVector(ray,-p.focal*size/p.magnification)
}

// The film holds black between the shaded walk and the putt. These
// values also multiply the HUD so the first read of the green fades in.
export function firstReactionBrightness(frame){
  const ramp=t=>Math.sqrt(Math.max(0,Math.min(1,t)))
  if(frame>=2243&&frame<2273)return ramp((2268-frame)/25)
  if(frame>=2273&&frame<2301)return ramp((frame-2279)/22)
  if(frame>=2570&&frame<2600)return ramp((2593-frame)/23)
}
