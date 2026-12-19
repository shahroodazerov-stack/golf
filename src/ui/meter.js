import { clamp, smooth } from '../game/physics.js'

// Measured white marker travel, in 30 Hz frames after contact. Columns
// mark start, arrival at the heel, departure, and the top of the dial.
// The three abbreviated tap-ins cut away before a complete sweep.
const cadence=[
  [3.0,11.66,14.68,24.42],[3.14,12.73,14.65,24.05],[3.21,13.23,15.15,21.59],[2.77,12.46,15.86,23.32],
  [4.22,14.26,14.26,23.61],[3.44,12.95,14.47,22.19],[3.83,12.97,18.61,25.02],[1.12,10.41,15.47,21.93],
  [3.23,12.01,16.29,23.4],[3.25,13.39,15.83,22.49],[2.75,12.63,14.69,23.04],[4.09,13.05,15.58,23.06],
  [3.8,14.86,15.54,23.9],[3.14,11.63,14.49,23.59],[2.92,11.64,14.42,22.31],[2.69,12.54,15.08,22.98],
  [2.11,12.12,15.59,23.53],[3.56,13.42,15.12,22.88],[3.27,13.21,18.18,23.88],[3.19,13.22,13.78,23.29],
  [4.25,13.57,14.94,21.88],[1.84,11.66,13.04,22.42],[4.41,13.43,16.11,24.53],[2.66,12.19,16.84,23.57],
  [3.04,12.01,14.53,22.82],[3.23,13.18,14.05,23.4],[3.96,14.18,15.46,23.94],[3.12,13.29,18.71,24.39],
  null,[3.05,12.53,15.63,23.13],[3.7,12.98,14.67,22.03],[3.65,13.17,17.74,23.92],
  [3.58,13.15,15.71,24.12],[3.54,12.7,16.02,24.41],[4.38,13.54,17.74,24.31],[3.17,12.97,17.44,23.64],
  [3.48,12.67,16.83,23.47],[3.5,12.09,17.1,24.67],[3.2,13.1,14.97,24.26],[3.56,13.51,15.71,24.45],
  null,[2.96,12.2,15.45,23.24],[3.18,11.14,15.72,23.38],[3.71,12.7,18.69,25.03],
  [2.8,12.88,15.65,23.14],[4.25,13.34,14.64,24.86],[3.78,13.84,17.31,23.26],[3.48,12.14,18.26,24.47],
  [3.06,11.64,14.07,22.09],[4.0,14.06,14.06,21.1],[3.86,14.68,15.1,23.38],[4.86,13.93,18.82,23.97],
  [4.53,13.63,18.74,25.51],[4.08,14.3,16.35,24.93],[3.07,12.31,16.31,23.41],[2.3,11.86,12.63,21.99],
  [4.01,13.8,17.01,24.58],[4.13,13.46,15.89,24.73],[2.65,13.34,13.35,21.95],[3.71,13.87,15.1,23.12],
  [2.29,11.89,15.35,22.74],[3.25,12.19,17.78,23.25],[3.0,12.34,19.0,24.28],[3.17,13.29,16.44,22.99],
  [3.2,12.5,18.35,24.08],[3.34,13.16,17.81,24.72],null
]
const fullStroke=[3,12,14.8,24.5],shortStroke=[3.2,12.6,15.5,23.6]
function travel(t,a,b){
  const u=clamp((t-a)/(b-a))
  return u+.19*u*(1-u)*(2*u-1)
}

// A dot falls toward the bottom of the dial, accelerates up the swing
// plane, then leaves a short red stroke pointing at the impact angle.
// Coordinates are fractions of the dial radius. Every value depends on
// shot time so rewinding and playing at a different frame rate agree.
export function strokeTrace(seconds,face,path,putt,index){
  const f=seconds*30
  const [begin,bottom,back,top]=cadence[index]??(putt?shortStroke:fullStroke)
  const down=travel(f,begin,bottom),up=travel(f,back,top)
  const settled=smooth(top+1,top+13,f)
  const angle=Math.PI/180
  const tilt=clamp(face,-28,28)*(putt?.92:.7)*angle
  const start=clamp(path,-20,20)*angle
  function point(t){
    const fall=travel(t,begin,bottom),rise=travel(t,back,top)
    const y=fall*(1-rise)
    return [y*Math.sin(start)+rise*Math.sin(tilt),y*Math.cos(start)-rise*Math.cos(tilt)]
  }
  const [x,y]=point(f)
  const [tx,ty]=point(f-8.2)
  const trace=1-settled
  return {
    x,y,
    tailX:tx*trace+.14*x*settled,
    tailY:ty*trace+.14*y*settled,
    bead:smooth(begin-1,begin+1,f)*(1-settled),
    shine:clamp(.22+.78*(1-settled))*Math.max(down,up),
    contact:up,
    settled
  }
}

export function updateMeter(circle,r,report,selected){
  const hit=!!r.ball,charged=r.state==='charge',swing=r.state==='swing'
  const power=charged?r.releasePower:selected
  const recorded=report?.power??r.power*100
  const time=r.swingTime
  const glow=hit?smooth(.54,.87,time):0
  const label=!hit&&(!swing||time<-.75)?Math.round(100*power)+'%':''
  const text=circle.querySelector('span')
  if(text.textContent!==label)text.textContent=label
  const fill=charged?clamp(r.charge):swing?smooth(-.72,-.04,time):hit?1:0
  const near=hit?clamp(1-Math.abs(100-recorded)*.4):0
  const arc=charged?fill:fill*(1-glow)*(hit?.2+.8*near:1)
  circle.style.setProperty('--fill',180*arc+'deg')
  circle.style.setProperty('--ring',charged?1:.54*clamp(fill*1.5)*(1-.78*glow))
  circle.style.setProperty('--mark',glow)
  circle.style.setProperty('--sweep',fill)
  circle.classList.toggle('hit',hit)
  circle.classList.toggle('over',hit&&recorded>100)
  if(!hit)return
  const point=strokeTrace(time,report?.face??r.face,report?.path??r.path,r.putt,r.replay?.index)
  const needle=circle.querySelector('.trace')
  const [sweep,tip,bead]=needle.children
  const x=50+point.x*42,y=50+point.y*42
  const tailX=50+point.tailX*42,tailY=50+point.tailY*42
  const dx=x-tailX,dy=y-tailY
  const scale=1.35/Math.max(1,Math.hypot(dx,dy))
  sweep.setAttribute('d',`M${tailX} ${tailY}L${x-dy*scale} ${y+dx*scale}L${x+dy*scale} ${y-dx*scale}Z`)
  sweep.setAttribute('opacity',point.shine)
  tip.setAttribute('x1',x)
  tip.setAttribute('y1',y)
  tip.setAttribute('x2',x-dx*.24)
  tip.setAttribute('y2',y-dy*.24)
  tip.setAttribute('opacity',Math.max(point.bead,point.contact*.86))
  bead.setAttribute('cx',x)
  bead.setAttribute('cy',y)
  bead.setAttribute('opacity',point.bead)
}
