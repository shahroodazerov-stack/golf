import { clamp } from './physics.js'

// Retain the address at pointer down. The same move yields the same aim
// whether a device delivers two pointer events or a hundred. Each axis
// has its own slack so a small sideways wobble won't alter a short putt.
export class AimDrag {
  constructor(event,round,width,height){
    this.id=event.pointerId
    this.x=event.clientX
    this.y=event.clientY
    this.aim=round.aim
    this.power=round.power
    this.putt=round.putt
    this.width=width
    this.height=height
    this.slack=event.pointerType==='touch'?6:3
    this.gain=event.shiftKey?.23:1
    this.moved=false
  }
  apply(event,round){
    if(this.id!==event.pointerId || round.state!=='aim')return
    const shift=d=>Math.sign(d)*Math.max(0,Math.abs(d)-this.slack)
    const dx=shift(event.clientX-this.x)/this.width
    const dy=shift(this.y-event.clientY)/this.height
    if(!this.moved&&!dx&&!dy)return
    this.moved=true
    // At a 132 ft putter range, a direct screen-height mapping gave
    // roughly four inches per pixel on a small phone. Start with the
    // same gain as fine keyboard adjustments and accelerate gradually.
    const gain=this.putt?.12+1.19*Math.abs(dy):1
    const power=clamp(this.power+this.gain*gain*dy,.002,1)
    const yaw=this.aim+this.gain*dx*(this.putt?.44:1.1)
    if(yaw!==round.aim||power!==round.power)round.adjust(yaw-round.aim,power-round.power)
  }
}

// A swing drawn on the meter. Pull down to take the club back, then push up
// through the start. The top of the stroke sets the power, its speed the
// tempo, and any sideways drift opens the path. Positions are in units of
// the dial's radius. Times are in seconds, taken from the input device.
export class SwingStick {
  constructor(event,radius){
    this.id=event.pointerId
    this.radius=radius
    this.x=event.clientX
    this.y=event.clientY
    this.depth=0
    this.top=null
    this.drawn=false
  }

  // Returns the finished stroke once the pointer passes the start.
  move(event){
    if(event.pointerId!==this.id)return null
    const x=(event.clientX-this.x)/this.radius,y=(event.clientY-this.y)/this.radius
    const time=event.timeStamp/1000
    if(!this.drawn){
      if(y<.09)return null
      this.drawn=true
    }
    if(!this.top||y>=this.top.y-.015){
      // Resting at the top keeps the clock waiting.
      if(!this.top||y>this.top.y)this.top={x,y,time}
      else this.top.time=time
      this.depth=clamp(y/1.55,0,1.075)
      return null
    }
    if(y>.04)return null
    const rise=this.top.y-y,drift=x-this.top.x
    if(rise<.2)return null
    const tempo=clamp((time-this.top.time)/(.15+.09*Math.sqrt(this.top.y)),.2,4)
    // A straight stroke passes within a finger's width of the start.
    const degrees=v=>Math.sign(v)*Math.max(0,Math.abs(v)-1.6)
    const path=degrees(Math.atan2(drift,rise)*180/Math.PI)
    const face=degrees(Math.atan2(x,this.top.y+.35)*180/Math.PI)*.5
    return {tempo,path:clamp(path*.62,-18,18),face:clamp(face,-12,12)}
  }
}

// Only the key or pointer that started a charge may release it. Measure
// the interval at the device, including events between rendered frames.
export class SwingPress {
  constructor(round){this.round=round}
  begin(source,time){
    if(this.round.state!=='aim')return
    this.source=source
    this.start=time
    this.round.begin()
  }
  sync(time){
    if(this.source)this.round.updateCharge(Math.max(0,(time-this.start)/1000))
  }
  end(source,time){
    if(!this.source||this.source!==source)return
    this.sync(time)
    this.source=null
    if(this.round.state==='charge')this.round.release()
  }
  cancel(){
    this.source=null
    if(this.round.state==='charge')this.round.setState('aim')
  }
}
