import { clamp, smooth } from '../game/physics.js'

// A dot falls toward the bottom of the dial, accelerates up the swing
// plane, then leaves a short red stroke pointing at the impact angle.
// Coordinates are fractions of the dial radius. Every value depends on
// shot time so rewinding and playing at a different frame rate agree.
export function strokeTrace(seconds,face,path,putt){
  const f=seconds*30
  const down=smooth(1,13.7,f),up=smooth(15,putt?25:25.8,f)
  const settled=smooth(26,38,f)
  const angle=Math.PI/180
  const tilt=clamp(face,-28,28)*(putt?.92:.7)*angle
  const start=clamp(path,-20,20)*angle
  function point(t){
    const fall=smooth(1,13.7,t),rise=smooth(15,putt?25:25.8,t)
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
    bead:smooth(1,5,f)*(1-settled),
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
  circle.style.setProperty('--ring',charged?1:clamp(fill*1.5)*(1-.78*glow))
  circle.style.setProperty('--mark',glow)
  circle.style.setProperty('--sweep',fill)
  circle.classList.toggle('hit',hit)
  circle.classList.toggle('over',hit&&recorded>100)
  if(!hit)return
  const point=strokeTrace(time,report?.face??r.face,report?.path??r.path,r.putt)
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
