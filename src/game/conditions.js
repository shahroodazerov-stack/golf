import { Vector3 } from 'three'
import { random } from './course.js'
import { divotField } from './divots.js'
import { clamp, smooth } from './physics.js'

// What a live round adds to the ball: moving air, the way the ball sits in
// the grass, the slope under the feet, trees and the flagstick. The recorded
// round has none of these. Its flights were measured with them built in.
const RAD=Math.PI/180
export const MPH=.44704

export const winds=Object.freeze({
  calm:{label:'Calm',scale:.3,add:0},
  course:{label:'Light',scale:1,add:0},
  breezy:{label:'Breezy',scale:1.3,add:2.6},
  strong:{label:'Strong',scale:1.6,add:6.2}
})
// Dent is how far a pitch mark leans against the ball, in radians for a
// 13 m/s landing, and scuff the pace lost in the turf, in s/m of impact.
// On a level medium green a 3 iron releases about 32 feet, a 7 iron 14
// and a lob wedge 1. A driver runs 22 yards on a level medium fairway, 8 on
// a soft one and 33 on a firm one.
export const grounds=Object.freeze({
  soft:{label:'Soft',spring:.78,drag:1.17,plug:.5,dent:.19,scuff:.05,fairway:{spring:.75,dent:.2,scuff:.04}},
  normal:{label:'Medium',spring:1,drag:1,plug:.2,dent:.13,scuff:.03,fairway:{spring:1,dent:.13,scuff:.021}},
  firm:{label:'Firm',spring:1.17,drag:.87,plug:.06,dent:.095,scuff:.024,fairway:{spring:1.25,dent:.085,scuff:.015}}
})
export const greens=Object.freeze({
  slow:{label:'Slow',drag:1.2},
  normal:{label:'Tournament',drag:1},
  fast:{label:'Fast',drag:.84}
})

// Mean depth of the ball in each cut of grass, zero on top and one buried.
// The measured strikes from these lies belong to a ball at this depth.
const usual={'Light Rough':.4,Rough:.62,Bunker:.12,Fairway:.05}

export class Day {
  constructor(course,{wind='course',ground='normal',green='normal',seed=1,grove=null}={}){
    this.course=course
    this.grove=grove
    this.ground=grounds[ground]??grounds.normal
    this.green=greens[green]??greens.normal
    this.seed=seed
    const dice=this.dice(0)
    this.phase=Array.from({length:6},()=>dice()*Math.PI*2)
    const {scale,add}=winds[wind]??winds.course
    const base=course.wind,speed=base.length()
    const turn=add?(dice()-.5)*1.5:0
    const strength=speed*scale+add*(.8+.4*dice())
    const x=speed?base.x/speed:Math.sin(turn),z=speed?base.z/speed:-Math.cos(turn)
    this.wind=new Vector3(x*Math.cos(turn)-z*Math.sin(turn),0,z*Math.cos(turn)+x*Math.sin(turn)).multiplyScalar(strength)
    this.speed=strength
    this.tmp=new Vector3()
  }

  dice(...salt){
    let n=this.seed*48271+this.course.number*6121|0
    for(const s of salt){
      n=Math.imul(n^Math.round(s*1000),0x5bd1e995)
      n^=n>>>15
    }
    return random(n>>>0)
  }

  // The wind at a point. Grass slows the lowest air, so a high ball meets
  // half as much again as one that is kept down. Gusts drift with the wind.
  // Without a clock the answer is the average that a caddie would call.
  at(p,clock,out=new Vector3()){
    out.copy(this.wind)
    if(!this.speed)return out
    const height=Math.max(.3,p.y-(this.floor??=this.course.height(0,-6)))
    let share=clamp(Math.pow(height/16,.17),.42,1.28)
    if(this.grove&&height<26)share*=this.grove.shelter(p,this.wind)
    out.multiplyScalar(share)
    if(clock===undefined)return out
    const ux=this.wind.x/this.speed,uz=this.wind.z/this.speed
    const t=clock-(p.x*ux+p.z*uz)/Math.max(1.5,this.speed)
    const [a,b,c,d,e,f]=this.phase
    const along=.52*Math.sin(.37*t+a)+.31*Math.sin(.97*t+b)+.17*Math.sin(2.3*t+c)
    const across=.6*Math.sin(.29*t+d)+.4*Math.sin(1.13*t+e)
    const lively=.19+.35*(1-share)*Number(share<1)
    out.multiplyScalar(1+lively*1.35*along)
    const side=this.speed*share*lively*.7*across
    out.x-=uz*side
    out.z+=ux*side
    out.y+=this.speed*share*lively*.22*Math.sin(1.7*t+f)
    return out
  }

  drag(lie){
    return lie==='Green'||lie==='Fringe'?this.green.drag:lie==='Bunker'||lie==='Path'?1:this.ground.drag
  }
  spring(lie){
    return lie==='Bunker'||lie==='Path'||lie==='Rocks'?1:lie==='Green'?1+.7*(this.ground.spring-1):lie==='Fairway'||lie==='Tee Box'?this.ground.fairway.spring:this.ground.spring
  }

  // How the cut grass takes a landing.
  turf(lie){
    return lie==='Green'||lie==='Fringe'?this.ground:this.ground.fairway
  }

  obstruct(ball,from){
    return !!this.grove?.meet(ball,from,ball.dice)
  }

  // The divot under a ball on cut turf, or null.
  divot(x,z){
    return (this.divots??=divotField(this.course))(x,z)
  }

  // How the ball came to rest. A steep landing sinks into long grass and
  // plugs in sand. One that rolled to a stop sits up.
  settle(ball,origin,lie){
    const dice=this.dice(origin.x,origin.z,2)
    const mean=usual[lie]
    if(mean===undefined)return null
    const u=(dice()+dice())/2
    const direct=!!ball&&ball.bounces<=1
    const steep=ball?clamp((ball.entry??0)/.9):.4
    let deep
    if(lie==='Fairway'){
      const hole=this.divot(origin.x,origin.z)
      if(hole)return {deep:{filled:.3,old:.26,open:.62}[hole.kind]+.12*u,mean,divot:hole.kind}
      deep=.1*u
    }
    else if(lie==='Bunker')deep=direct&&steep>.5&&dice()<.35+this.ground.plug?.62+.38*u:.22*u
    else deep=clamp(mean+1.05*(u-.5)+(direct?.2*(steep-.3):-.05))
    return {deep,mean}
  }
}

// What the caddie would call, in metres. The ball comes down at about 50°,
// so a climb costs most of its height. Per mile an hour a head wind takes
// 1.05% off a shot and a tail wind adds .75%.
export function playsLike(p,pin,wind){
  const d=Math.hypot(pin.x-p.x,pin.z-p.z)
  const along=(wind.x*(pin.x-p.x)+wind.z*(pin.z-p.z))/Math.max(.1,d)/MPH
  return Math.max(0,d+.85*(pin.y-p.y)-d*along*(along<0?.0105:.0075))
}

const words=[[.16,'Clean'],[.34,'Sitting up'],[.56,'Settled'],[.78,'Nestled down'],[1.01,'Buried']]

// What the club can do with that lie, relative to the usual one.
export function readLie(lay,lie,factor=1){
  if(!lay)return {energy:1,spin:1,rise:0,shut:0,spread:0,turn:0,percent:Math.round(100*factor),word:lie==='Tee Box'?'Teed':'Clean'}
  const {deep,mean,divot}=lay,over=deep-mean
  const long=lie==='Rough'||lie==='Light Rough'
  const sand=lie==='Bunker'
  // Blades between the face and a ball that sits up act like water on a
  // tyre. The shot jumps out with little spin.
  const flyer=long?smooth(.08,.24,deep)*smooth(.52,.34,deep):0
  const energy=clamp(1-(sand?.42:long?.34:divot?.24:.08)*over+.035*flyer,.45,1.12)
  const spin=clamp(1-.4*flyer-(long||divot?.55:.3)*Math.max(0,over),.3,1.05)
  const percent=clamp(Math.round(100*factor*energy),20,100)
  const spread=(long||sand||divot?.012+.055*deep:.004)
  return {energy,spin,flyer,rise:RAD*(1.3*flyer-2.4*Math.max(0,over)),shut:long?RAD*2.6*Math.max(0,deep-.45):0,
    spread,turn:RAD*(long||sand||divot?.35+1.5*deep:.08),percent,
    word:divot?{filled:'Sanded divot',old:'Old divot',open:'In a divot'}[divot]:sand&&deep>.6?'Plugged':flyer>.6?'Flyer lie':words.find(([limit])=>deep<limit)[1]}
}

// Grade of the ground under the ball, seen along the line of play. The first
// is positive uphill, the second when the ball lies above a right-hander's feet.
export function stance(course,p,aim){
  let x=0,z=0
  // The feet and the ball together cover about a metre.
  for(const [dx,dz] of [[0,0],[-.5*Math.cos(aim),-.5*Math.sin(aim)],[.35*Math.sin(aim),-.35*Math.cos(aim)],[-.35*Math.sin(aim),.35*Math.cos(aim)]]){
    const n=course.normal(p.x+dx,p.z+dz)
    x-=n.x/n.y/4
    z-=n.z/n.y/4
  }
  return {up:Math.atan(x*Math.sin(aim)-z*Math.cos(aim)),above:Math.atan(x*Math.cos(aim)+z*Math.sin(aim))}
}

// Change a flat-ground launch for the stance and the lie. The club swings
// parallel to the slope. With the ball above the feet the loft of the club
// looks left, the more so the more loft it has.
export function strike(shot,{slope,read,dice}){
  if(shot.putt)return shot
  const v=shot.v,flat=Math.hypot(v.x,v.z)
  let speed=v.length(),angle=Math.atan2(v.y,flat),heading=Math.atan2(v.x,-v.z)
  if(slope){
    const up=clamp(slope.up,-.32,.32),above=clamp(slope.above,-.32,.32)
    heading-=above*Math.tan(clamp(angle*1.32,.05,.95))+.12*up
    angle+=up*.72
    speed*=1-.3*Math.abs(above)-.12*Math.max(0,up)
    shot.tilt-=above*.36
  }
  if(read){
    speed*=read.energy
    angle+=read.rise
    heading-=read.shut
    shot.spin*=read.spin
    if(dice){
      const bell=()=>dice()+dice()+dice()-1.5
      speed*=1+read.spread*bell()*1.4
      heading+=read.turn*bell()*1.4
      shot.spin*=1+2*read.spread*bell()
    }
  }
  angle=clamp(angle,.5*RAD,72*RAD)
  v.set(Math.sin(heading)*Math.cos(angle),Math.sin(angle),-Math.cos(heading)*Math.cos(angle)).multiplyScalar(speed)
  return shot
}

// Where to drop after the ball crosses into the sea: the last dry, level
// ground under its path, two club lengths back from the edge.
export function relief(course,trail,origin){
  const dry=p=>{
    const lie=course.surface(p.x,p.z)
    return lie!=='Water'&&lie!=='Rocks'&&!course.out(p.x,p.z)
  }
  for(let i=trail.length-1;i>0;i--){
    const a=trail[i],b=trail[i-1],n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.5))
    for(let k=0;k<=n;k++){
      const p=a.clone().lerp(b,k/n)
      if(!dry(p))continue
      const back=new Vector3(b.x-a.x,0,b.z-a.z)
      if(back.lengthSq()<1e-6)return null
      back.normalize()
      for(let d=2.2;d<16;d+=1){
        const q=p.clone().addScaledVector(back,d)
        if(!dry(q)||course.normal(q.x,q.z).y<.92||course.surface(q.x,q.z)==='Bunker')continue
        if(Math.hypot(q.x-origin.x,q.z-origin.z)<3)return null
        return q
      }
      return null
    }
  }
  return null
}
