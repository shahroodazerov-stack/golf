import { Euler, Quaternion, Vector3 } from 'three'
import { smooth } from '../game/physics.js'
import { interpolate, swingPose } from './swing.js'

const V=(...v)=>new Vector3(...v)
const Q=(...v)=>new Quaternion().setFromEuler(new Euler(...v,'YXZ'))
const up=V(0,1,0)

// After the downhill miss the eyes stay on the rolling ball while the
// shoulders turn away from the camera. Measured from the crown, brim,
// shoulders, belt and both elbows, with depth inferred from limb lengths.
// Pelvis offset from the resting stance, then chest and head angles in
// course space. Distances in metres and angles in radians.
const body=[
  [19978,.0639,.923,.0096,.6579,-1.6272,.06,.6642,-1.0509,.3973],
  [19984,.1099,.9142,.0396,.6076,-1.582,.0107,.7521,-.9097,.2273],
  [19990,.1133,.913,.064,.5768,-1.5118,-.022,.7723,-.8084,.0919],
  [19995,.0983,.9157,.0791,.5376,-1.396,-.0267,.7309,-.7364,.011],
  [20000,.0763,.9179,.0898,.4808,-1.2327,-.0094,.6513,-.6644,-.0416],
  [20004,.0565,.9171,.0963,.4258,-1.0711,.0133,.5746,-.5989,-.0638],
  [20008,.0356,.9136,.1008,.3702,-.912,.038,.4921,-.5268,-.0701],
  [20012,.0179,.908,.1027,.3184,-.7756,.0549,.4106,-.4423,-.0719],
  [20016,.0088,.9027,.1012,.2713,-.6483,.0539,.3364,-.362,-.0759],
  [20020,.0101,.8991,.0955,.2353,-.5252,.0391,.2799,-.3018,-.0833],
  [20024,.0231,.8959,.0839,.211,-.4128,.0251,.2468,-.269,-.0923],
  [20028,.049,.8923,.0653,.1904,-.3122,.0136,.2375,-.2634,-.1003],
  [20032,.0858,.8865,.0389,.1594,-.2185,-.0002,.2488,-.2764,-.1069],
  [20036,.1257,.8809,.009,.1097,-.1562,-.0148,.277,-.3026,-.1141],
  [20040,.1591,.8764,-.0195,.0441,-.1407,-.0225,.32,-.3502,-.1243],
  [20044,.1821,.874,-.0413,-.0255,-.1784,-.0214,.3701,-.4213,-.1368],
  [20048,.1938,.8754,-.0528,-.084,-.2335,-.0155,.4152,-.4933,-.1476],
  [20052,.1966,.8793,-.0571,-.1284,-.2797,-.019,.455,-.5493,-.1473],
  [20056,.1973,.8852,-.0598,-.1625,-.313,-.0427,.4856,-.5884,-.1348],
  [20060,.197,.8934,-.0654,-.1921,-.3299,-.0679,.5141,-.6131,-.1042],
  [20064,.2379,.9048,-.0787,-.2399,-.3484,-.1003,.4931,-.6185,-.0659],
  [20068,.3042,.9155,-.0945,-.2928,-.3365,-.1315,.4664,-.6132,-.0295]
]

// Arm directions from vertical, then putter bearing, elevation and distance
// from the grip centre to the lead palm along the shaft.
const arms=[
  [19978,.6838,-.1489,-.6911,-.1419,-.4059,.6107,.1247,.2391,.3801,-1.2869,-.0387],
  [19984,.6744,-.088,-.7798,.0955,-.2581,.4839,.0455,.3477,.4814,-1.2,.0531],
  [19990,.5579,-.0964,-.7008,.3061,-.1465,.3388,-.0425,.2794,.534,-1.119,.0889],
  [19995,.5049,-.1684,-.5694,.5075,-.0811,.1835,-.1044,.2021,.5399,-.8441,.0983],
  [20000,.5432,-.2839,-.4358,.7043,-.0453,.0256,-.1502,.1397,.5023,-.3849,.0896],
  [20004,.5966,-.3593,-.3766,.8075,-.0403,-.0665,-.1762,.1086,.519,.0175,.102],
  [20008,.6044,-.3872,-.3373,.79,-.0518,-.1238,-.1969,.0938,.6259,.2985,.1694],
  [20012,.5402,-.3776,-.3202,.6776,-.0819,-.156,-.2194,.0963,.7296,.4796,.313],
  [20016,.4612,-.3403,-.2777,.5927,-.0992,-.1749,-.2216,.123,.8058,.525,.4482],
  [20020,.4002,-.289,-.2056,.5708,-.097,-.1899,-.1976,.1612,.8556,.4403,.5282],
  [20024,.3314,-.2364,-.1538,.57,-.1089,-.2077,-.164,.1768,.9174,.3363,.555],
  [20028,.2593,-.1949,-.1019,.5677,-.1414,-.2216,-.147,.19,.9728,.2227,.5564],
  [20032,.1963,-.1841,-.0242,.4431,-.1768,-.2331,-.1527,.1868,1.019,.2378,.5751],
  [20036,.1544,-.1773,.0378,.3534,-.1947,-.2428,-.1676,.175,1.0566,.2571,.5951],
  [20040,.1257,-.1709,.0602,.2655,-.1959,-.2571,-.1759,.1432,1.0894,.2566,.6099],
  [20044,.1076,-.152,.0117,.2442,-.1801,-.287,-.1654,.0734,1.1201,.249,.618],
  [20048,.1113,-.1203,-.0349,.2529,-.1688,-.315,-.1537,.0232,1.1476,.2407,.6214],
  [20052,.1183,-.0937,-.0609,.2671,-.1728,-.3301,-.1449,.0027,1.1691,.2336,.622],
  [20056,.1211,-.0783,-.069,.2758,-.1782,-.3336,-.1383,.0047,1.183,.2277,.6216],
  [20060,.1195,-.072,-.0677,.278,-.1744,-.3288,-.1328,.0186,1.1914,.2226,.6209],
  [20064,.1153,-.0707,-.0629,.2763,-.1706,-.3158,-.1278,.0367,1.1967,.2179,.6203],
  [20068,.1103,-.0712,-.0576,.2733,-.1682,-.2993,-.123,.0556,1.2011,.2132,.6198]
]

export function watchPutt(r,frame){
  const {origin,course}=r
  const h=course.height(origin.x,origin.z)
  const pose=swingPose(r.swingTime,r.club,r.type,r.power,origin.y-h)
  const initial=Math.PI/2-r.aim-2*Math.PI
  const [,x,y,z,tx,ty,tz,hx,hy,hz]=interpolate(frame,body)
  const [,la,lb,lc,ld,ra,rb,rc,rd,az,el,slide]=interpolate(frame,arms)
  const yaw=initial+1.34*smooth(19994,20036,frame)
  const offset=V(x,0,z)
  pose.origin=origin.clone().setY(h)
    .add(V(0,0,-pose.reach).applyAxisAngle(up,initial)).add(offset)
  pose.yaw=yaw
  pose.pelvis.set(0,y,0)
  pose.hipQ.copy(Q(.122-.07*smooth(19990,20020,frame),.0066,0))
  pose.torsoQ.copy(Q(tx,ty-yaw,tz))
  pose.headQ.copy(Q(hx,hy-yaw,hz))
  pose.neckQ.copy(pose.torsoQ).slerp(pose.headQ,.51)
  pose.follow=pose.back=0
  pose.putterStroke=true

  function arm(sign,a,b,c,d){
    function direction(s,t){
      return V(Math.sin(s)*Math.cos(t),-Math.cos(s)*Math.cos(t),Math.sin(t))
        .applyAxisAngle(up,-yaw)
    }
    const upper=direction(a,b),lower=direction(c,d)
    const palm=V(sign*.197251,.481484,.015672).applyQuaternion(pose.torsoQ)
      .add(pose.pelvis).addScaledVector(upper,.291/.861).addScaledVector(lower,.303/.861)
    return {upper,lower,palm}
  }
  const left=arm(1,la,lb,lc,ld),right=arm(-1,ra,rb,rc,rd)
  pose.palm=(sign,palm)=>palm.copy(sign>0?left.palm:right.palm)
  pose.pole=(sign,pole)=>pole.copy(sign>0?left.upper:right.upper)
  // Opening the trail hand frees the club to swing up. The lead hand
  // then lets it slip down to the steel just above the putter head.
  pose.shaft.set(-Math.cos(az)*Math.cos(el),Math.sin(el),Math.sin(az)*Math.cos(el))
    .applyAxisAngle(up,-yaw)
  pose.grip.copy(left.palm).addScaledVector(pose.shaft,-slide)
  pose.grip.x-=.012*(1-smooth(19978,19991,frame))
  pose.relaxAmount=.716*smooth(19979,19993,frame)
  pose.leftRelaxAmount=.16*smooth(20002,20010,frame)*(1-smooth(20015,20023,frame))
  pose.hand=(sign,q)=>{
    if(sign<0)q.slerp(new Quaternion().setFromUnitVectors(V(0,0,1),right.lower)
      .multiply(Q(0,0,-.48)),smooth(19979,19993,frame))
  }
  // Each foot stays planted in course space until it takes the weight.
  // The lead heel opens first, the trail leg then comes through.
  pose.step=(sign,ankle,rotation)=>{
    const lead=sign>0
    const step=lead?smooth(20004,20020,frame):smooth(20017,20038,frame)
    const next=lead?smooth(20034,20056,frame):0
    const foot=ankle.applyAxisAngle(up,initial)
    foot.x+=(lead?.162:-.081)*step+.213*next
    foot.z+=(lead?-.12:.139)*step-.144*next
    foot.y+=.061*Math.sin(Math.PI*step)+.053*Math.sin(Math.PI*next)
    foot.sub(offset).applyAxisAngle(up,-yaw)
    rotation.premultiply(Q(0,initial-yaw+step*(lead?1.61:1.26)-.18*next,0))
  }
  return pose
}
