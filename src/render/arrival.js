import { Quaternion,Euler,Vector3 } from 'three'
import { smooth } from '../game/physics.js'
import { swingPose,interpolate } from './swing.js'

const V=(...args)=>new Vector3(...args)
const rotation=(pitch,yaw,roll)=>new Quaternion().setFromEuler(new Euler(pitch,yaw,roll,'YXZ'))
const up=V(0,1,0)

// A foot stays in world space until the next step. This also lets the
// body lean away from a heavy bag without pulling either shoe along.
function step(pose,sign,ankle,q,from,to,start,end,lift,turn=0){
  const t=smooth(start,end,pose.frame)
  const swing=Math.sin(t*Math.PI)
  ankle.lerpVectors(from,to,t).sub(pose.origin).applyAxisAngle(up,-pose.yaw).divide(pose.scale)
  ankle.y=.078+swing*lift
  const yaw=(Math.PI-pose.yaw+sign*.16)*(1-turn)+sign*.125*turn
  q.copy(rotation(swing*(.18-.32*t),yaw,0))
  if(!pose.carrying){
    // Roll from the planted heel to the toes. The pivot remains fixed
    // while the ankle travels above the ground through double support.
    const off=smooth(start-8,start+2,pose.frame)*(1-smooth(start+2,start+9,pose.frame))
    const land=smooth(end-8,end-2,pose.frame)*(1-smooth(end-2,end+6,pose.frame))
    const pitch=.69*off-.414*land
    const pivot=V(0,-.075,pitch>0?.187:-.055)
    const ground=pivot.clone().applyAxisAngle(up,yaw)
    q.multiply(rotation(pitch,0,0))
    ankle.add(ground).sub(pivot.applyQuaternion(q))
  }
}

// Lower the hips on long steps so neither leg has to stretch through
// the floor. Lengths and sockets are in the same space as the rig.
function settle(p){
  for(const sign of [-1,1]){
    const ankle=V(sign*p.stance,.078,.03)
    p.step(sign,ankle,rotation(0,sign*.125,0))
    const hip=V(sign*.114715,-.005209,-.011326).applyQuaternion(p.hipQ).add(p.pelvis)
    const reach=Math.sqrt(Math.max(0,.902**2-(hip.x-ankle.x)**2-(hip.z-ankle.z)**2))
    p.pelvis.y-=Math.max(0,hip.y-ankle.y-reach)
  }
  return p
}

export function firstCaddie(r,f){
  const p=swingPose(-1,r.club,r.type,r.power,r.origin.y)
  const hoist=smooth(22,44,f)*(1-smooth(60,81,f))
  const travel=smooth(26,65,f)
  const hands=smooth(63,91,f)
  const rest=smooth(81,93,f)*(1-smooth(94,106,f))
  const check=smooth(95,107,f)*(1-smooth(107,122,f))
  const set=smooth(61,89,f)
  const still=smooth(105,243,f)
  const shift=.1*smooth(13,32,f)+.108*travel+.223*set+.034*rest-.058*check
  p.frame=f
  p.bends=undefined
  p.carrying=true
  p.origin=V(.625+shift,0,2.11+.247*smooth(19,37,f)+.816*travel)
  p.yaw=Math.PI+.29*hoist-.09*rest
  p.scale=V(.865,.877+.045*still,.86)
  p.pelvis.set(0,.948+.006*hands-.011*hoist,0)
  p.hipQ.copy(rotation(.029,0,-.064*hoist))
  p.torsoQ.copy(rotation(.092+.1*hoist,.04-.166*hoist,-.111-.094*hoist+.101*set+.051*rest-.071*check))
  p.neckQ.copy(rotation(.063,.099*hoist,.014))
  p.headQ.copy(rotation(.07,.23*hoist-.29*check,-.096*hoist))
  p.back=p.follow=p.heel=0
  p.palm=(sign,point)=>{
    if(sign>0)point.set(.281+.051*hoist,.847-.029*hoist,.077)
      .lerp(V(.105,1.033,.352),hands)
    else point.set(-.212-.043*hoist,1.03+.064*hoist,.099-.138*hoist)
      .lerp(V(-.157,1.084,.361),hands)
  }
  p.step=(sign,ankle,q)=>{
    if(sign>0)step(p,sign,ankle,q,V(.587,0,2.12),V(.933,0,3.068),25,46,.113)
    else step(p,sign,ankle,q,V(.802,0,2.435),V(1.257,0,3.148),46,69,.15)
  }
  // The rim follows the right hand as the lower pocket swings outward.
  p.bag=V(.687+.395*travel+.345*hoist-.152*smooth(49,82,f)*(1-smooth(82,92,f)),.121*hoist,1.953+.943*travel)
  p.bagTilt=.39*hoist
  return settle(p)
}

// Lead and trail footfalls occur on separate beats. The hips keep
// moving between them as the player checks the club and turns to the ball.
const approach=[
  // frame, pelvis XZ, yaw, forward lean, side bend, pelvis height
  [12,-.318,2.107,3.022,.083,.066,.988],
  [28,-.408,2.112,3.028,.056,.096,.979],
  [46,-.456,2.22,3.01,.058,.102,.981],
  [62,-.46,2.22,3.001,.069,.118,.979],
  [74,-.452,2.16,3.007,.083,.101,.981],
  [85,-.529,1.929,2.974,.131,.124,.976],
  [95,-.596,1.61,2.896,.197,.136,.951],
  [104,-.626,1.194,2.827,.245,.14,.964],
  [112,-.668,.764,2.697,.298,.153,.96],
  [118,-.672,.49,2.363,.368,.112,.951],
  [124,-.699,.246,2.06,.418,.081,.923],
  [131,-.728,.122,1.866,.492,.043,.911],
  [139,-.779,.045,1.681,.517,.017,.919],
  [149,-.851,.015,1.609,.543,.004,.927],
  [164,-.926,0,1.567,.556,.0,.928],
  [177,-.94,0,1.559,.559,.0,.928]
]
// Frame, grip in body space, shaft direction. The club points away
// from the lens while the player checks it, then turns into profile.
const inspection=[
  [12,-.2122,.9915,.09,.1374,-.4678,.8731],
  [18,-.2518,.9156,.116,.1255,-.5722,.8104],
  [26,-.2687,.8736,.086,.1001,-.6659,.7393],
  [40,-.26,.86,.081,.1483,-.7186,.6795],
  [57,-.2636,.8558,.06,.1607,-.7023,.6935],
  [64,-.2972,.8612,.09,.1775,-.672,.719],
  [68,-.3632,.9727,.12,.2556,-.726,.6384],
  [72,-.3382,1.0528,.183,.2487,-.5802,.7756],
  [76,-.2522,1.1039,.243,.1541,-.3451,.9258],
  [80,-.1276,1.1385,.31,.012,-.0107,.9999],
  [84,-.0231,1.1615,.335,-.1011,.2294,.9681],
  [88,-.0116,1.2106,.3676,-.1233,.442,.8885],
  [92,.0287,1.2591,.3874,-.127,.4915,.8616],
  [96,.0697,1.2386,.4196,-.142,.4795,.866],
  [100,.1032,1.2028,.4288,-.1633,.3479,.9232],
  [104,.1067,1.181,.4146,-.1287,.1391,.9819],
  [108,.0929,1.0779,.4138,-.1693,.0018,.9856],
  [112,.0082,1.0308,.4071,-.2196,.0798,.9723],
  [116,.0027,.9855,.3412,-.2254,-.0307,.9738],
  [120,.0003,.9126,.3612,-.2597,-.1622,.952],
  [124,.0002,.8862,.3713,-.1849,-.196,.963],
  [128,.0002,.8633,.3295,-.1729,-.2286,.958],
  [132,.0002,.8416,.2891,.0047,-.4031,.9151],
  [136,.0001,.8078,.2388,.0892,-.6083,.7887],
  [140,-.0021,.7963,.2301,-.1457,-.7383,.6585],
  [145,-.0034,.7858,.2477,-.1163,-.7396,.663],
  [150,.012,.78,.286,-.052,-.741,.669],
  [160,.018,.775,.304,-.018,-.747,.665],
  [172,.018,.774,.304,-.018,-.747,.665]
]

export function firstPlayer(r,f){
  const p=swingPose(-1,r.club,r.type,r.power,r.origin.y)
  const [,x,z,yaw,lean,roll,h]=interpolate(f,approach)
  const ready=smooth(147,177,f)
  p.frame=f
  p.origin=V(x,0,z).lerp(V(0,0,-p.reach).applyAxisAngle(up,Math.PI/2-r.aim),ready)
  p.yaw=yaw*(1-ready)+(Math.PI/2-r.aim)*ready
  p.scale=V(.887+.113*ready,.88+.026*smooth(81,157,f),.93+.07*ready)
  p.pelvis.lerp(V(0,h,0),1-ready)
  if(p.bends)p.bends=p.bends.map(angle=>angle*ready)
  p.hipQ.slerp(rotation(.052,.068*Math.sin((f-75)*.17),roll*.4),1-ready)
  p.torsoQ.slerp(rotation(lean-.09*smooth(111,124,f)*(1-smooth(141,160,f)),-.12*smooth(69,94,f),roll),1-ready)
  p.neckQ.slerp(rotation(lean+.053-.123*smooth(111,124,f)*(1-smooth(141,160,f)),-.11,roll),1-ready)
  p.headQ.slerp(rotation(.093+.638*smooth(80,138,f),-.18-.14*smooth(96,116,f),roll*.49),1-ready)
  const [,gx,gy,gz,dx,dy,dz]=interpolate(f,inspection)
  const address=smooth(142,169,f)
  p.grip.lerp(V(gx,gy,gz),1-address)
  p.shaft.lerp(V(dx,dy,dz),1-address).normalize()
  const greet=smooth(5,14,f)*(1-smooth(15,24,f))
  const lift=smooth(58,78,f)
  const join=smooth(75,85,f)
  p.palm=(sign,point)=>{
    if(sign>0){
      const hand=V(.243+.086*lift,.935+.31*lift,.096+.188*lift)
      hand.lerp(V(.57,1.413,.114),greet)
      point.lerp(hand,1-join)
    }else point.lerp(p.grip,1-join)
  }
  p.pole=(sign,pole)=>{
    const raise=smooth(59,73,f)*(1-smooth(75,88,f))
    pole.lerp(V(sign,-.099,-.34),raise)
  }
  p.heel=p.follow=p.back=0
  p.step=(sign,ankle,q)=>{
    const target=ankle.clone()
    if(sign>0){
      if(f<96)step(p,sign,ankle,q,V(-.512,0,2.071),V(-.658,0,1.629),69,82,.1)
      else step(p,sign,ankle,q,V(-.658,0,1.629),V(-.822,0,-.049),104,123,.159,smooth(108,126,f))
    }else{
      if(f<114)step(p,sign,ankle,q,V(-.457,0,2.254),V(-.633,0,.875),82,104,.146)
      else step(p,sign,ankle,q,V(-.633,0,.875),V(-.87,0,.287),123,146,.119,smooth(123,142,f))
    }
    ankle.lerp(target,smooth(sign>0?125:139,170,f))
  }
  return settle(p)
}
