// Fit the lift and drag of a live ball (air() in src/game/physics.js) to the
// PGA Tour averages published by TrackMan, and print what each club does.
//
//   node tools/offline/live-air.mjs [--fit]
//
// Without --fit the coefficients in the game are checked. The fit also stays
// near the wind tunnel: lift .12 to .27 for spin ratios from .05 to .3, drag
// about .25 to .39 for ratios from .1 to .6.
import {air,RADIUS,GRAVITY} from '../../src/game/physics.js'

const YARD=.9144,MPH=.44704,RAD=Math.PI/180
const share=1.184*Math.PI*RADIUS**2/(2*.04593)
// Ball speed in mph, launch in degrees, spin in rpm, then height in yards,
// landing angle in degrees and carry in yards.
const tour=[
  ['Driver',167,10.9,2686,32,38,275],['3 wood',158,9.2,3655,30,43,243],['5 wood',152,9.4,4350,31,47,230],
  ['Hybrid',146,10.2,4437,29,47,225],['3 iron',142,10.4,4630,27,46,212],['4 iron',137,11,4836,28,48,203],
  ['5 iron',132,12.1,5361,31,49,194],['6 iron',127,14.1,6231,30,50,183],['7 iron',120,16.3,7097,32,50,172],
  ['8 iron',115,18.1,7998,31,50,160],['9 iron',109,20.4,8647,30,51,148],['PW',102,24.2,9304,29,52,136]
]

const model=q=>(v,ratio)=>{
  const s=Math.min(ratio,.55)
  return {lift:q[0]*(1-Math.exp(-s/q[1]))+q[2]*s,drag:q[3]+q[4]*s+q[5]*s*s+q[6]/(1+Math.exp((v-q[7])/4))}
}

function fly(mph,launch,rpm,force){
  const dt=1/240
  let x=0,y=0,vx=mph*MPH*Math.cos(launch*RAD),vy=mph*MPH*Math.sin(launch*RAD),spin=rpm*Math.PI/30,peak=0
  for(let t=0;t<15;t+=dt){
    const speed=Math.hypot(vx,vy),{lift,drag}=force(speed,spin*RADIUS/speed),k=share*speed
    const nx=vx-k*(drag*vx+lift*vy)*dt,ny=vy+(k*(lift*vx-drag*vy)-GRAVITY)*dt,from=[x,y]
    x+=(vx+nx)/2*dt
    y+=(vy+ny)/2*dt
    vx=nx
    vy=ny
    spin*=Math.exp(-dt/23.5)
    peak=Math.max(peak,y)
    if(y<0){
      x=from[0]+(x-from[0])*from[1]/(from[1]-y)
      break
    }
  }
  return {carry:x/YARD,peak:peak/YARD,land:Math.atan2(-vy,vx)/RAD}
}

function loss(q){
  const force=model(q)
  let sum=((q[6]-.2)/.08)**2+((q[7]-20)/6)**2+q[5]**2+(q[2]/.3)**2
  if(q[2]<0)sum+=(q[2]/.05)**2
  if(q[5]<-.3)sum+=((q[5]+.3)/.1)**2
  for(const [name,mph,launch,rpm,height,land,carry] of tour){
    const o=fly(mph,launch,rpm,force)
    // The driver is hit most, and the shortest club anchors the other end.
    const weight=name==='Driver'?4:name==='PW'?2:1
    sum+=weight*(((o.carry-carry)/2)**2+(o.peak-height)**2+((o.land-land)/1.2)**2)
  }
  for(const [s,lift] of [[.05,.12],[.1,.17],[.2,.235],[.3,.27]])sum+=.5*((force(60,s).lift-lift)/.03)**2
  for(const s of [.1,.2,.3,.6])sum+=.5*((force(45,s).drag-(.225+.27*s))/.04)**2
  return sum
}

// Downhill simplex.
function minimise(f,start,step,rounds=2500){
  const n=start.length
  let s=[start,...start.map((_,i)=>start.map((v,j)=>v+(i===j?step[i]:0)))].map(x=>[f(x),x])
  for(let k=0;k<rounds;k++){
    s.sort((a,b)=>a[0]-b[0])
    const mid=start.map((_,j)=>s.slice(0,n).reduce((sum,p)=>sum+p[1][j],0)/n)
    const at=t=>{
      const x=mid.map((v,j)=>v+t*(s[n][1][j]-v))
      return [f(x),x]
    }
    const turned=at(-1)
    if(turned[0]<s[0][0]){
      const far=at(-2)
      s[n]=far[0]<turned[0]?far:turned
    }else if(turned[0]<s[n-1][0])s[n]=turned
    else{
      const near=at(.5)
      if(near[0]<s[n][0])s[n]=near
      else s=s.map(([value,x],i)=>i?(y=>[f(y),y])(x.map((v,j)=>(v+s[0][1][j])/2)):[value,x])
    }
  }
  return s.sort((a,b)=>a[0]-b[0])[0]
}

let force=air
if(process.argv.includes('--fit')){
  const best=[[.3,.15,0,.21,.25,0,.1,20],[.25,.1,.1,.2,.3,0,.12,22],[.35,.2,0,.22,.2,.1,.1,18]]
    .map(start=>minimise(loss,start,[.03,.03,.03,.02,.05,.1,.03,2])).sort((a,b)=>a[0]-b[0])[0]
  console.log('lift and drag',best[1].map(v=>v.toFixed(5)).join(' '))
  force=model(best[1])
}
for(const [name,mph,launch,rpm,height,land,carry] of tour){
  const o=fly(mph,launch,rpm,force)
  console.log(name.padEnd(7),`carry ${o.carry.toFixed(0)} (${carry})  height ${o.peak.toFixed(1)} (${height})  landing ${o.land.toFixed(1)}° (${land}°)`)
}
