// Keeps "Auto" graphics near the refresh rate. It judges the median frame,
// so one stall while a shader compiles does not count, and it steps back up
// only after a long calm spell. A step that failed waits twice as long.
export const steps=Object.freeze([
  {scale:1,samples:4,occlusion:.5,shafts:true,grass:1,canopy:4},
  {scale:.87,samples:4,occlusion:.5,shafts:true,grass:.85,canopy:4},
  {scale:.77,samples:2,occlusion:.5,shafts:true,grass:.65,canopy:4},
  {scale:.68,samples:2,occlusion:.5,shafts:false,grass:.45,canopy:2},
  {scale:.6,samples:0,occlusion:0,shafts:false,grass:.3,canopy:1},
  {scale:.5,samples:0,occlusion:0,shafts:false,grass:.15,canopy:1}
])
const WINDOW=1500,LEAST=6,SETTLE=700

export class Governor{
  constructor(level=0){
    this.level=level
    this.best=Infinity
    this.patience=15000
    this.calm=0
    this.hold()
  }

  // Start a new measurement, after a cut or a change of level.
  hold(){
    this.frames=[]
    this.elapsed=-SETTLE
    this.slow=0
  }

  // ms: time since the last presented frame. Returns a step when it changes.
  sample(ms){
    if(!(ms>0)||ms>4000){
      this.hold()
      return null
    }
    this.elapsed+=ms
    if(this.elapsed<0)return null
    this.frames.push(ms)
    if(this.elapsed<WINDOW||this.frames.length<LEAST)return null
    const sorted=this.frames.sort((a,b)=>a-b),median=sorted[sorted.length>>1]
    const span=this.elapsed
    this.frames=[]
    this.elapsed=0
    // The fastest median seen is the refresh interval of the display.
    this.best=Math.min(this.best,median)
    if(median>21){
      this.calm=0
      this.slow++
      if(this.slow<2&&median<40||this.level===steps.length-1)return null
      if(this.raised){
        this.patience=Math.min(240000,this.patience*2)
        this.raised=false
      }
      return this.move(median>55?3:median>32?2:1)
    }
    this.slow=0
    this.calm+=span
    if(this.level&&median<=Math.max(17.2,this.best*1.04)&&this.calm>=this.patience){
      this.raised=true
      return this.move(-1)
    }
    return null
  }

  move(by){
    this.level=Math.min(steps.length-1,Math.max(0,this.level+by))
    this.calm=0
    this.hold()
    return steps[this.level]
  }
}
