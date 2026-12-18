import { Round, CONTACT } from './round.js'
import { clamp } from './physics.js'

// Absolute frame numbers from the 30 Hz reference. Meter readings describe
// the filmed input device, not club-face angles in the launch solver. The
// heading corrections below are radians relative to the line to the cup.
export const shots=[
  {start:0,scout:[343,449],contact:CONTACT,cut:659,power:.97,
    meter:{face:8.15,path:-5.2,power:97,transition:'PERFECT'}},
  {start:920,scout:[946,1273],contact:1319.25,cut:1469,power:1,offset:0,loft:9.82,
    meter:{face:15.84,path:0,power:100,transition:'PERFECT'}},
  {start:1686,scout:[1713,1817],contact:1857.25,power:.97,offset:-.0422,
    meter:{face:15.24,path:0,power:97,transition:'UNDERSWING'}},
  {start:2273,contact:2408,power:.11,offset:-.028,
    meter:{face:-4.98,path:0,power:54,transition:'OVERSWING'}}
]
export const FPS=30
export const lastFrame=2599

function setShot(r,shot){
  if(shot.offset!==undefined){
    const p=r.origin,q=r.course.pin
    r.aim=Math.atan2(q.x-p.x,p.z-q.z)+shot.offset
  }
  r.loft=shot.loft??0
  r.power=shot.power
  r.predict()
}

// Store a checkpoint at address only. Every ball position, including the
// starting lie of the next stroke, comes from Round and its 240 Hz solver.
export class Replay {
  constructor(round){
    this.round=round
    this.checkpoints=[]
    this.index=-1
    this.frame=-1
    this.paused=false
    const simulation=new Round()
    for(const shot of shots){
      setShot(simulation,shot)
      this.checkpoints.push({...simulation,events:[],scores:[...simulation.scores],history:[...simulation.history]})
      simulation.fire()
      simulation.tick(45)
      simulation.advance()
    }
  }

  tick(dt){
    if(this.paused)return
    this.seek(this.frame+dt*FPS)
    if(this.frame===lastFrame)this.paused=true
  }

  seek(frame){
    frame=clamp(frame,0,lastFrame)
    const i=shots.findLastIndex(shot=>frame>=shot.start)
    const shot=shots[i],r=this.round
    if(i!==this.index || frame<this.frame){
      const saved=this.checkpoints[i]
      Object.assign(r,saved,{scores:[...saved.scores],history:[...saved.history],events:[]})
      this.index=i
      this.frame=shot.start
    }
    const start=shot.contact-(CONTACT-473)
    if(frame>=start){
      if(r.address)r.fire()
      if(r.state!=='result')r.tick((frame-Math.max(start,this.frame))/FPS)
      if(r.state==='result')r.elapsed=Math.max(0,(frame-shot.contact)/FPS-r.ball.time)
    }
    this.frame=frame
    this.shot=shot
    r.time=frame/FPS
    r.scout=!!shot.scout && frame>=shot.scout[0] && frame<shot.scout[1]
    r.replay=this
  }
}
