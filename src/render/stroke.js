import { clamp, smooth } from '../game/physics.js'
import { playedPose, swingPose, takeBack } from './swing.js'

// The measured strokes run on the clock of the film. A player at the meter
// keeps their own time. While the club is drawn back it stands wherever the
// hand has brought it, and on release it swings down from that very place.
const angle=(a,b)=>Math.acos(clamp(a.dot(b)/(a.length()*b.length()),-1,1))
const apart=(p,q)=>angle(p.shaft,q.shaft)+1.6*p.grip.distanceTo(q.grip)
const STEP=1/120,LATEST=-.03

const strokeAt=(r,t,ground)=>r.short?
  swingPose(t,r.club,r.type,r.power,r.origin.y-ground,true):playedPose(r,t,ground)
const setup=(r,{power=r.power,predicted=r.predicted}={})=>
  ({club:r.club,type:r.type,origin:r.origin,short:r.tapIn,power,predicted})

// The film holds full swings and a few short shots, so between them the
// measured poses go all the way back and through at half power. A player
// who wants half the distance stops with the hands at the hip, and for
// three quarters with the lead arm level. Both sides of the swing shrink
// alike. The numbers are shares of the rise of the hands at full power.
const sizes={
  Full:[p=>1.1*p-.1,p=>1.1*p-.05],
  Pitch:[p=>.8*p+.2,p=>.85*p+.15],
  Splash:[p=>.6*p+.4,p=>.55*p+.45],
  Chip:[()=>1,p=>.6*p+.4]
}

// How high the hands stand at the ball, at the top and at the finish.
const heights=new Map()
function reach(r,ground){
  const height=r.origin.y-ground,key=[r.club.index,r.type,height.toFixed(3)].join()
  if(!heights.has(key)){
    if(heights.size>60)heights.clear()
    const at=t=>playedPose({...r,power:1,predicted:undefined},t,ground).grip.y
    let top=0,finish=0
    for(let t=-.7;t<0;t+=STEP)top=Math.max(top,at(t))
    for(let t=0;t<.7;t+=STEP)finish=Math.max(finish,at(t))
    heights.set(key,{ball:at(0),top,finish})
  }
  return heights.get(key)
}

// Times of the measured backswing by the share of its path covered.
function backswing(r,ground,down){
  let last=strokeAt(r,-1.2,ground),length=0
  const rest=last,path=[[0,-1.2]]
  let far=0,half=0
  for(let t=-1.2+STEP;t<=LATEST;t+=STEP){
    const p=strokeAt(r,t,ground),step=apart(p,last)
    length+=step
    path.push([length,t,0,p.grip.y])
    far=Math.max(far,path.at(-1)[2]=apart(p,rest))
    last=p
  }
  // The club is slowest where it turns. A full swing pauses there, and
  // starts down after the pause.
  while(half<path.length-1&&!(path[half][2]>.6*far))half++
  let top=half,least=Infinity
  for(let i=half;i<path.length-2;i++){
    const speed=path[i+2][0]-path[Math.max(0,i-2)][0]
    if(speed<least){least=speed;top=i}
  }
  while(top<path.length-1&&path[top+1][1]<=-down&&path[top+1][0]-path[top][0]<.05)top++
  const turn=path[top][1],size=!r.short&&sizes[r.type]?.[0](r.power)
  if(size<1){
    const {ball,top:high}=reach(r,ground),goal=ball+(high-ball)*Math.max(.04,size)
    const short=path.findIndex(p=>p[3]>=goal)
    if(short>0&&short<top)top=short
  }
  const whole=Math.max(1e-6,path[top][0])
  const back=share=>{
    const goal=clamp(share)*whole
    let lo=0,hi=top
    while(hi-lo>1){
      const mid=(lo+hi)>>1
      if(path[mid][0]<goal)lo=mid
      else hi=mid
    }
    const [a,ta]=path[lo],[b,tb]=path[hi]
    return b>a?ta+(tb-ta)*clamp((goal-a)/(b-a)):tb
  }
  back.turn=turn
  return back
}

// The time of the measured pose at which the arms of a shorter swing stop.
// Towards full power the limit moves out until nothing is held back.
function through(r,ground){
  const size=!r.short&&sizes[r.type]?.[1](r.power)
  if(!(size<1))return Infinity
  const {ball,finish}=reach(r,ground),goal=ball+(finish-ball)*Math.max(.06,size)
  let t=FREE+.03
  while(t<1.2&&strokeAt(r,t,ground).grip.y<goal)t+=STEP
  return t/(1-smooth(.84,1,r.power))
}
// The ball is gone before the arms begin to slow.
const FREE=.03
const settle=(t,limit)=>t<=FREE||limit===Infinity?t:FREE+(limit-FREE)*(1-Math.exp((FREE-t)/(limit-FREE)))

// The putter hangs in one plane and needs no separate face to turn.
function ease(p,rest,w){
  for(const k of ['pelvis','grip'])p[k].lerp(rest[k],w)
  for(const k of ['torsoQ','hipQ','neckQ','headQ'])p[k].slerp(rest[k],w)
  p.shaft.lerp(rest.shaft,w).normalize()
  return p
}

export class LiveStroke{
  // The clock is the time that the measured pose stands for.
  constructor(){this.clock=t=>t}

  span(r,ground,down){
    const key=[r.club.index,r.type,r.power.toFixed(3),r.short,(r.origin.y-ground).toFixed(3),down].join()
    if(this.key!==key){
      this.key=key
      this.back=backswing(r,ground,down)
    }
    return this.back
  }

  // Where the club was let go, and where the downswing passes nearest to it.
  release(r,ground){
    const {drawn}=r
    if(this.drawn===drawn)return
    this.drawn=drawn
    const before=setup(r,drawn),after=setup(r)
    this.held=this.span(before,ground,r.windup)(drawn.share)
    this.before=before
    this.after=after
    const start=strokeAt(before,this.held,ground)
    // Look only on the way down. A short sand shot turns late.
    let best=Infinity
    for(let t=Math.max(-r.windup,this.span(after,ground,r.windup).turn);t<=LATEST;t+=1/240){
      const d=apart(strokeAt(after,t,ground),start)
      if(d<best-1e-4){best=d;this.from=t}
    }
    // The arms stop where the shot was meant to end, and after a moment
    // the club sinks back a little way.
    const limit=through(after,ground)
    this.limit=limit
    const held=smooth(1.6,.5,limit)
    this.clock=t=>{
      if(t>=0)return settle(t,limit)*(1-.34*held*smooth(1,2.5,t))
      // Start from rest and meet the measured stroke at its own speed.
      const x=clamp(-t/r.windup)
      return this.from*(1-(1-x)**(r.windup/-this.from))
    }
  }

  pose(r,time,ground){
    if(r.state==='charge'){
      this.clock=t=>t
      const s=setup(r)
      return strokeAt(s,this.span(s,ground,r.downswing)(r.drawShare),ground)
    }
    if(!r.drawn||r.state==='aim'){
      this.clock=t=>t
      this.drawn=null
      return null
    }
    this.release(r,ground)
    const p=strokeAt(this.after,this.clock(time),ground)
    if(time>0&&this.limit<Infinity){
      // The body turns on to face the target.
      const body=strokeAt(this.after,settle(time,2.2*this.limit),ground)
      for(const k of ['pelvis','hipQ','torsoQ','neckQ','headQ','stance','heel','step'])p[k]=body[k]
    }
    const hold=1-smooth(0,.72,1+time/r.windup)
    if(time>=0||hold<=0)return p
    const rest=strokeAt(this.before,this.held,ground)
    if(p.slide)p.slide=p.slide.map((v,i)=>v+(rest.slide[i]-v)*hold)
    return p.clubQ?takeBack(p,rest,hold,false):ease(p,rest,hold)
  }
}
