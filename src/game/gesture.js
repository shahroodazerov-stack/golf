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
