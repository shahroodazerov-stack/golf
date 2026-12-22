import { Quaternion, Vector3 } from 'three'
import { smooth } from '../game/physics.js'

// The arms were fitted to a film shot from behind, where the trunk hides the
// elbows. From the front the elbow of a long club lay inside the ribs. Live
// strokes are seen from every side, so there the elbow turns about the line
// from shoulder to wrist until the arm lies on the shirt instead of in it.

// Height, half width, middle and half depth of the shirt, in the space the
// figure was built in.
const girth=[
  [1.00,.150,.022,.105],[1.06,.157,.023,.112],[1.16,.150,.031,.111],
  [1.24,.157,.031,.113],[1.32,.179,.028,.117],[1.42,.165,.026,.114]
]
const BASE=new Vector3(0,.976473,.002685)
const GAP=.008,EASE=.006,STEP=Math.PI/45
// Places along the arm and how thick it is there: upper arm, then forearm.
const upper=[[.62,.032],[.82,.04]],lower=[[0,.045],[.25,.044],[.5,.039],[.75,.033]]

function outside(x,y,z){
  let i=0
  while(i<girth.length-2&&y>girth[i+1][0])i++
  const p=girth[i],q=girth[i+1],t=Math.min(1,Math.max(0,(y-p[0])/(q[0]-p[0])))
  const at=k=>p[k]+(q[k]-p[k])*t
  z-=at(2)
  // Fuller at the corners than an ellipse.
  const l=((Math.abs(x)/at(1))**2.4+(Math.abs(z)/at(3))**2.4)**(1/2.4)
  return (l-1)*Math.hypot(x,z)/Math.max(l,.001)+2*Math.max(0,y-1.42,.97-y)
}

const point=new Vector3(),local=new Vector3(),chest=new Quaternion(),hips=new Quaternion()
// How far a point is from the shirt. Below the ribs the shirt goes with the hips.
function gap(p,pelvis){
  const height=local.copy(p).sub(pelvis).applyQuaternion(chest).add(BASE).y
  const high=outside(local.x,height,local.z),w=smooth(1.07,1.17,height)
  if(w===1)return high
  local.copy(p).sub(pelvis).applyQuaternion(hips).add(BASE)
  const low=outside(local.x,local.y,local.z)
  return low+(high-low)*w
}

function room(shoulder,elbow,wrist,pelvis){
  let sum=0
  for(const [t,r] of upper)sum+=Math.exp(-(gap(point.lerpVectors(shoulder,elbow,t),pelvis)-r)/EASE)
  for(const [t,r] of lower)sum+=Math.exp(-(gap(point.lerpVectors(elbow,wrist,t),pelvis)-r)/EASE)
  return -EASE*Math.log(sum)
}

const axis=new Vector3(),middle=new Vector3(),arm=new Vector3(),away=new Vector3(),trial=new Vector3(),cross=new Vector3()
// Turns the elbow clear of the trunk and returns what is still missing.
export function clearTrunk(sign,shoulder,elbow,wrist,{pelvis,torsoQ,hipQ}){
  chest.copy(torsoQ).invert()
  hips.copy(hipQ).invert()
  const now=room(shoulder,elbow,wrist,pelvis),lack=EASE*Math.log1p(Math.exp((GAP-now)/EASE))
  if(lack<.0003)return 0
  axis.subVectors(wrist,shoulder).normalize()
  arm.subVectors(elbow,shoulder)
  middle.copy(shoulder).addScaledVector(axis,arm.dot(axis))
  arm.subVectors(elbow,middle)
  away.set(sign,-.1,.45).applyQuaternion(torsoQ)
  away.addScaledVector(axis,-away.dot(axis))
  const most=Math.atan2(cross.crossVectors(arm,away).dot(axis),arm.dot(away))
  const at=angle=>room(shoulder,trial.copy(arm).applyAxisAngle(axis,angle).add(middle),wrist,pelvis)
  // Turn no further than the arm needs.
  const steps=Math.max(1,Math.ceil(Math.abs(most)/STEP))
  let best=now,top=0
  for(let k=1;k<=steps;k++){
    const c=at(most*k/steps)
    if(c>best){best=c;top=k}
  }
  const want=Math.min(now+lack,best-.0005)
  if(!top||want<=now)return Math.max(0,GAP-now)
  let low=0,high=top/steps
  for(let k=1;k<=top;k++)if(at(most*k/steps)>=want){low=(k-1)/steps;high=k/steps;break}
  for(let k=0;k<12;k++){
    const t=(low+high)/2
    if(at(most*t)<want)low=t
    else high=t
  }
  at(most*high)
  elbow.copy(trial)
  return Math.max(0,GAP-want)
}
