import { Vector3 } from 'three'
import { random } from './course.js'

// Where the hole is cut for a live round. The replay keeps the filmed holes.
// A committee looks for a spot four paces from the edge of the green, on a
// grade that lets a missed putt come to rest, with no ridge beside the cup.
const PACES=3.6,GRADE=.03,STEP=.5,SPAN=60

const grade=(course,x,z)=>{
  const n=course.normal(x,z)
  return [n.x/n.y,n.z/n.y]
}

// Every fair place on the green, best effort where the whole green is steep.
export function fairHoles(course){
  const {x:x0,z:z0}=course.datum,side=2*SPAN+1
  const green=new Uint8Array(side*side)
  for(let j=0;j<side;j++)for(let i=0;i<side;i++)
    green[j*side+i]=Number(course.surface(x0+(i-SPAN)*STEP,z0+(j-SPAN)*STEP)==='Green')
  const reach=Math.ceil(PACES/STEP),spots=[]
  for(let j=reach;j<side-reach;j++)for(let i=reach;i<side-reach;i++){
    if(!green[j*side+i])continue
    let edge=PACES
    for(let b=-reach;b<=reach;b++)for(let a=-reach;a<=reach;a++)
      if(!green[(j+b)*side+i+a])edge=Math.min(edge,Math.hypot(a,b)*STEP)
    if(edge<PACES)continue
    const x=x0+(i-SPAN)*STEP,z=z0+(j-SPAN)*STEP
    const [u,v]=grade(course,x,z)
    let bend=0,steep=Math.hypot(u,v)
    for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const [p,q]=grade(course,x+a,z+b)
      bend=Math.max(bend,Math.hypot(p-u,q-v))
      steep=Math.max(steep,Math.hypot(p,q))
    }
    spots.push({x,z,steep,bend})
  }
  // The second and the ninth fall steeply from end to end. There the
  // gentlest corner of the green has to do.
  const fair=spots.filter(s=>s.steep<=GRADE&&s.bend<=.012)
  if(fair.length>=24)return fair
  const cost=s=>s.steep+s.bend
  const least=Math.min(...spots.map(cost))
  return spots.filter(s=>cost(s)<=least+.006)
}

export function cutHole(course,seed=1){
  const holes=fairHoles(course)
  if(!holes.length)return course.pin.clone()
  const dice=random((seed*7919+course.number*104729)>>>0)
  dice()
  const {x,z}=holes[Math.floor(dice()*holes.length)]
  return new Vector3(x,course.height(x,z),z)
}
