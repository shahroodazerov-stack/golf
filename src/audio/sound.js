import { clamp } from '../game/physics.js'

export class Sound {
  constructor(){
    this.samples=new Map()
    this.buffers=new Map()
    this.playing=new Set()
    this.enabled=true
    this.paused=false
    if(!window.AudioContext)return
    const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
    worker.onmessage=({data})=>{
      this.samples.set(data.key,data)
      this.environment()
    }
    // Browsers require a trusted gesture before an AudioContext can start.
    const unlock=()=>this.resume()
    for(const key of ['pointerdown','keydown'])window.addEventListener(key,unlock,{once:true})
    document.addEventListener('visibilitychange',()=>this.sync())
  }

  resume(){
    if(!this.enabled||!window.AudioContext)return
    if(!this.context){
      this.context=new AudioContext({latencyHint:'interactive'})
      this.master=this.context.createGain()
      this.master.gain.value=.87
      this.master.connect(this.context.destination)
    }
    this.sync()
    this.environment()
  }

  sync(){
    const ctx=this.context
    if(!ctx||ctx.state==='closed'||this.pending)return
    const quiet=!this.enabled||this.paused||document.hidden
    if(quiet?ctx.state==='suspended':ctx.state==='running')return
    // A second input can arrive before the AudioContext settles. Apply
    // the most recent intent after that asynchronous transition.
    this.pending=quiet?ctx.suspend():ctx.resume()
    this.pending.then(()=>{
      this.pending=null
      this.sync()
    },()=>{this.pending=null})
  }

  pause(value){
    if(value===this.paused)return
    this.paused=value
    this.sync()
  }

  toggle(){
    this.enabled=!this.enabled
    if(this.enabled)this.resume()
    else{
      this.clear()
      this.sync()
    }
  }

  clear(){
    for(const source of this.playing)source.stop()
    this.playing.clear()
    this.music=null
  }

  play(name,volume=1,delay=0,speed=1,loop=false,offset=0){
    const ctx=this.context
    if(!ctx||!this.enabled||!this.samples.has(name))return
    if(!this.buffers.has(name)){
      const {channels,rate}=this.samples.get(name)
      const buffer=ctx.createBuffer(2,channels[0].length,rate)
      channels.forEach((channel,i)=>buffer.copyToChannel(channel,i))
      this.buffers.set(name,buffer)
    }
    const source=ctx.createBufferSource(),gain=ctx.createGain()
    source.buffer=this.buffers.get(name)
    source.playbackRate.value=speed
    source.loop=loop
    gain.gain.value=volume
    source.connect(gain).connect(this.master)
    source.onended=()=>{
      this.playing.delete(source)
      gain.disconnect()
      source.disconnect()
    }
    if(!loop)this.playing.add(source)
    source.start(ctx.currentTime+delay,offset)
    return source
  }

  environment(){
    if(!this.context||!this.enabled)return
    if(this.afterPlay){
      this.bed?.stop()
      this.bed=null
      return
    }
    const name=this.coastal?'coast':'wind'
    if(this.bed?.buffer===this.buffers.get(name)&&this.bed)return
    const next=this.play(name,this.coastal?.74:1,0,1,true)
    if(next){
      this.bed?.stop()
      this.bed=next
    }
  }

  tick(round){
    const events=round.events.splice(0)
    const coastal=!!round.course.coast
    const frame=round.replay?.frame
    const afterPlay=frame>=40964
    if(coastal!==this.coastal||!!this.afterPlay!==afterPlay){
      this.afterPlay=afterPlay
      this.coastal=coastal
      this.environment()
    }
    if(!this.context||!this.enabled)return
    // A seek clears one-shot sources. Begin at the sample belonging to
    // the requested replay frame, even after entering through a deep link.
    if(frame>=40960){
      if(!this.music)this.music=this.play('closing',1,0,1,false,(frame-40890)/30)
    }else if(this.music){
      this.music.stop()
      this.music=null
    }
    const variation=1+.018*Math.sin(7*round.hole+12.03*round.strokes)
    for(const event of events){
      switch(event.type){
        case 'start':{
          if(round.putt)break
          const small=round.type!=='Full'
          const speed=small?.73:variation
          this.play('swing',small?.22:.93,Math.max(0,-round.swingTime-.194/speed),speed)
          break
        }
        case 'hit':{
          if(event.putt){
            this.play('putt',.24+.58*Math.sqrt(event.power),0,variation)
            break
          }
          const type=['driver','wood'][event.club]??'iron'
          const amount=round.type==='Full'?1:.46
          this.play(type,1.22*amount*Math.sqrt(event.power),0,variation)
          if(round.lie==='Bunker')this.play('splash',.4,.008,1.65)
          if(round.lie==='Tee Box')this.play('gallery',.92,1.46,variation)
          break
        }
        case 'bounce':
          this.play('bounce',.46*clamp(event.speed/13),0,variation)
          break
        case 'cup':
          this.play('cup',.86)
          break
        case 'score':
          if(round.ball.phase==='holed')this.play('gallery',event.delta<0?1.45:event.delta===0?1.11:.57,0,variation)
          break
        case 'lip':this.play('putt',.36,0,.79);break
        case 'splash':this.play('splash',.86);break
        case 'leaves':this.play('leaves',.25+.6*clamp(event.speed/35),0,variation);break
        case 'wood':this.play('wood-hit',.3+.8*clamp(event.speed/40),0,variation);break
        case 'stick':this.play('stick',.3+.7*clamp(event.speed/9),0,variation);break
      }
    }
  }
}
