// Finds out how fast this computer draws the game. The page visits the two
// heaviest holes on every level of graphics, holds the address, plays a full
// shot and notes three clocks: the display, the scripts and the graphics card.
const KEY='golf.speed'
export const levels=['high','ultra','medium','low'],holes=[6,18]
export const visits=levels.flatMap(quality=>holes.map(hole=>({quality,hole})))
export const phases={settle:3,aim:4,shot:7}

const store=()=>{try{return globalThis.sessionStorage}catch{return null}}
const remember=list=>{try{store()?.setItem(KEY,JSON.stringify(list))}catch{/* Private windows may refuse. */}}
export function recall(){
  try{const list=JSON.parse(store()?.getItem(KEY)??'[]');return Array.isArray(list)?list:[]}catch{return []}
}
export const address=index=>{
  const {quality,hole}=visits[index]
  return '?speed='+index+'&hole='+hole+'&seed=3&quality='+quality
}

const at=(sorted,q)=>sorted.length?sorted[Math.min(sorted.length-1,Math.floor(q*sorted.length))]:null
const round=(v,n=1)=>v===null?null:+v.toFixed(n)
// Milliseconds: the middle frame, the one that 19 out of 20 beat, the worst.
export function summary(frames){
  const s=[...frames].sort((a,b)=>a-b)
  return {middle:round(at(s,.5)),slow:round(at(s,.95)),worst:round(s.at(-1)??null),count:s.length}
}

// The best level that keeps up with a 60 Hz display on both holes. Screens
// that refresh faster still count as smooth at sixty frames a second.
export function recommend(results){
  for(const quality of ['ultra','high','medium','low']){
    const own=results.filter(r=>r.quality===quality)
    if(own.length===holes.length&&own.every(r=>r.frame.middle<=17.6&&r.frame.slow<=22))return quality
  }
  return null
}

// Time on the graphics card arrives some frames later, where the browser
// tells it at all. A break in its clock spoils every measurement under way.
export class CardClock{
  constructor(gl){
    this.gl=gl
    this.timer=gl.getExtension('EXT_disjoint_timer_query_webgl2')
    this.waiting=[]
    this.times=[]
  }
  begin(){
    if(!this.timer||this.open||this.waiting.length>8)return
    this.open=this.gl.createQuery()
    this.gl.beginQuery(this.timer.TIME_ELAPSED_EXT,this.open)
  }
  end(){
    if(!this.open)return
    this.gl.endQuery(this.timer.TIME_ELAPSED_EXT)
    this.waiting.push(this.open)
    this.open=null
  }
  collect(){
    const {gl,timer,waiting}=this
    if(!timer)return
    const broken=gl.getParameter(timer.GPU_DISJOINT_EXT)
    while(waiting.length&&(broken||gl.getQueryParameter(waiting[0],gl.QUERY_RESULT_AVAILABLE))){
      const query=waiting.shift()
      if(!broken)this.times.push(gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6)
      gl.deleteQuery(query)
    }
  }
}

export function report(results,machine){
  const rate=v=>v?(1000/v).toFixed(v>100?1:0)+' fps':'–'
  const ms=v=>v===null||v===undefined?'–':v.toFixed(1)
  const rows=results.map(r=>[r.quality,'hole '+r.hole,rate(r.frame.middle),ms(r.frame.middle),ms(r.frame.slow),ms(r.frame.worst),ms(r.script.middle),ms(r.card.middle),r.pixels])
  const table=[['level','view','rate','middle','19 of 20','worst','script','card','drawn'],...rows]
  const width=table[0].map((_,i)=>Math.max(...table.map(row=>String(row[i]).length)))
  return ['Pebble Beach speed test (times in milliseconds)',machine,'',
    ...table.map(row=>row.map((v,i)=>String(v).padEnd(width[i])).join('  ').trimEnd())].join('\n')
}

export class SpeedTest{
  constructor(game,index,{now=()=>performance.now()}={}){
    this.game=game
    this.index=index
    this.visit=visits[index]
    this.now=now
    this.frames=[];this.scripts=[]
    this.elapsed=0
    this.card=new CardClock(game.renderer.getContext())
    this.panel=document.createElement('aside')
    this.panel.id='trial'
    this.panel.innerHTML='<p>Speed test, <b>'+(index+1)+' of '+visits.length+'</b><span></span></p><button type="button">Stop</button>'
    this.panel.querySelector('span').textContent=' · '+this.visit.quality+' graphics, hole '+this.visit.hole
    this.panel.querySelector('button').addEventListener('click',()=>this.leave())
    document.body.append(this.panel)
  }

  // Once per presented frame, around everything the game does for it.
  begin(span){
    this.start=this.now()
    if(!(span>0)||span>4000)return
    this.elapsed+=span/1000
    if(this.elapsed>phases.settle&&!this.done){
      this.frames.push(span)
      if(this.elapsed>phases.settle+phases.aim&&!this.struck){
        this.struck=true
        this.game.round.fire()
      }
    }
    if(this.elapsed>phases.settle)this.card.begin()
  }
  end(){
    this.card.end()
    this.card.collect()
    if(this.elapsed>phases.settle&&!this.done)this.scripts.push(this.now()-this.start)
    if(this.elapsed<phases.settle+phases.aim+phases.shot||this.done)return
    this.done=true
    this.finish()
  }

  finish(){
    const {renderer,pipeline}=this.game,{width,height}=renderer.domElement,scale=pipeline.tier.scale
    const results=[...recall().slice(0,this.index),{...this.visit,frame:summary(this.frames),script:summary(this.scripts),
      card:summary(this.card.times),pixels:Math.round(width*scale)+'×'+Math.round(height*scale)}]
    remember(results)
    if(this.index+1<visits.length)location.search=address(this.index+1)
    else this.show(results)
  }

  show(results){
    const {renderer}=this.game,gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
    renderer.setAnimationLoop(null)
    const text=report(results,(info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER))+'\nWindow '+innerWidth+'×'+innerHeight+' at '+devicePixelRatio+'x')
    const best=recommend(results)
    this.panel.className='result'
    this.panel.innerHTML='<h2></h2><p></p><pre></pre><div><button type="button" class="use"></button><button type="button" class="copy">Copy the report</button><button type="button" class="back">Back to the game</button></div>'
    const q=s=>this.panel.querySelector(s)
    q('h2').textContent=best?best[0].toUpperCase()+best.slice(1)+' graphics run smoothly here':'No level reaches 60 frames a second here'
    q('p').textContent=best?'It kept up with a 60 Hz screen on both test holes.':'Auto lowers the resolution further than the fixed levels and is the best choice.'
    q('pre').textContent=text
    q('.use').textContent=best?'Use '+best:'Use auto'
    q('.use').addEventListener('click',()=>this.leave(best??'auto'))
    q('.copy').addEventListener('click',async()=>{
      try{await navigator.clipboard.writeText(text);q('.copy').textContent='Copied'}
      catch{getSelection().selectAllChildren(q('pre'))}
    })
    q('.back').addEventListener('click',()=>this.leave())
  }

  leave(quality){
    if(quality)this.game.choose?.('quality',quality)
    try{store()?.removeItem(KEY)}catch{/* Nothing was kept. */}
    location.href=location.pathname
  }
}
