import { lastFrame, highlightRange } from './replay.js'
import { AimDrag, SwingPress, SwingStick } from './gesture.js'
import { skills } from './settings.js'
export function controls(game) {
  const r=game.round
  document.getElementById('sound').addEventListener('click',()=>game.toggleSound())
  if(game.replay){
    const replay=game.replay
    const toggle=()=>{
      if(game.help)return
      game.sound?.resume()
      if(replay.paused && replay.frame===lastFrame)game.seek(0)
      replay.paused=!replay.paused
      game.syncSound()
    }
    const exit=()=>{location.href=location.pathname}
    const actions={
      saveClip(){
        const {first,last}=highlightRange(replay.frame)
        const clip={hole:r.hole,stroke:r.strokes,shot:replay.shot,frames:[first,last],
          link:new URL('?frame='+first,location.href).href}
        const file=new Blob([JSON.stringify(clip,null,2)],{type:'application/json'})
        const anchor=document.createElement('a')
        anchor.href=URL.createObjectURL(file)
        anchor.download='hole-'+r.hole+'-replay.json'
        anchor.click()
        setTimeout(()=>URL.revokeObjectURL(anchor.href),1000)
      },
      angle(){
        replay.alternate=!replay.alternate
        game.seek(highlightRange(replay.frame).first)
      },
      skip(){game.seek(Math.min(lastFrame,highlightRange(replay.frame).exit))},
      speed(){replay.speed=replay.speed===2?1:2;game.draw()}
    }
    const buttons=game.hud.ui
    const advance=()=>{
      if(!buttons.beginRound.hidden){exit();return}
      if(!buttons.continue.hidden){
        game.seek(replay.frame<41520?41565:replay.frame<41660?41685:lastFrame)
      }
    }
    const scores=()=>{
      if(buttons.viewScorecard.hidden)return
      replay.paused=true
      game.hud.showScores=!game.hud.showScores
      game.syncSound()
      game.draw()
    }
    buttons.viewScorecard.addEventListener('click',scores)
    buttons.continue.addEventListener('click',advance)
    buttons.beginRound.addEventListener('click',exit)
    const shortcuts={KeyX:'saveClip',KeyC:'angle',KeyA:'skip',KeyY:'speed'}
    for(const [id,action] of Object.entries(actions))document.getElementById(id).addEventListener('click',action)
    window.addEventListener('keydown',e=>{
      if(e.metaKey||e.ctrlKey||e.altKey)return
      if(e.code==='Escape'&&!game.help){exit();return}
      if(['Escape','KeyH','Slash'].includes(e.code)){game.toggleHelp();return}
      if(game.help)return
      if(!e.repeat&&e.code==='KeyY'&&!buttons.viewScorecard.hidden){scores();return}
      if(e.code==='KeyB'&&!buttons.beginRound.hidden){game.seek(41565);return}
      if((e.code==='Enter'||e.code==='KeyA')&&!e.repeat&&(!buttons.beginRound.hidden||!buttons.continue.hidden)){
        if(e.code==='Enter'&&e.target instanceof HTMLButtonElement)return
        e.preventDefault()
        advance()
        return
      }
      const action=shortcuts[e.code]
      if(action&&!game.hud.ui.transport.hidden&&!e.repeat)actions[action]()
      if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
        e.preventDefault()
        replay.paused=true
        game.seek(replay.frame+(e.code==='ArrowLeft'?-1:1)*(e.shiftKey?30:1))
      }
      if(e.code==='Space'&&!e.repeat){e.preventDefault();toggle()}
      if(e.code==='KeyM'&&!e.repeat)game.toggleSound()
    })
    for(const id of ['course','meter'])document.getElementById(id).addEventListener('click',toggle)
    for(const id of ['help','resume'])document.getElementById(id).addEventListener('click',()=>game.toggleHelp())
    document.querySelector('#instructions dl').innerHTML=`
      <dt>Tap or press Space</dt><dd>Pause or resume</dd>
      <dt>Left / right</dt><dd>Step one frame</dd>
      <dt>Shift + left / right</dt><dd>Step one second</dd>
      <dt>M</dt><dd>Toggle sound</dd>
      <dt>Y on round results</dt><dd>Show or hide the scorecard</dd>
      <dt>A or Enter after play</dt><dd>Continue or begin a new round</dd>
      <dt>Escape</dt><dd>Return to live play</dd>`
    document.querySelector('#instructions p').textContent='Replay · Holes 1–'+replay.checkpoints.at(-1).course.number
    document.getElementById('resume').textContent='Return to replay'
    return ()=>{}
  }
  const keys=new Set(),press=new SwingPress(r),photo=game.photo
  let drag=null,stick=null
  function start(source,time) {
    if(game.help||drag||press.source)return
    game.sound?.resume()
    if(r.state==='aim')press.begin(source,time)
    else r.advance()
  }
  function reset() {
    keys.clear()
    drag=null
    if(stick?.drawn&&r.state==='charge')r.setState('aim')
    stick=null
    press.cancel()
  }
  function help(){
    reset()
    game.toggleHelp()
  }
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return
    if(e.code==='Enter'&&e.target instanceof HTMLButtonElement&&e.target.id!=='meter')return
    if(e.code==='Space'||e.code==='Enter'||e.code.startsWith('Arrow'))e.preventDefault()
    if(e.repeat)return
    if(!game.help&&(e.code==='KeyP'||photo.on&&e.code==='Escape')){
      reset()
      photo.toggle()
      return
    }
    if(photo.key(e,true))return
    if(['Escape','KeyH','Slash'].includes(e.code)){help();return}
    if(game.help){
      if(e.code==='Space'||e.code==='Enter')help()
      return
    }
    keys.add(e.code)
    if(!drag){
      switch(e.code){
        case 'Space':case 'Enter':start(e.code,e.timeStamp);break
        case 'KeyQ':r.changeClub(-1);break
        case 'KeyE':r.changeClub(1);break
        case 'KeyC':r.changeType();break
        case 'KeyV':case 'KeyZ':if(r.address)r.scout=!r.scout;break
        case 'KeyM':game.toggleSound();break
      }
    }
  })
  window.addEventListener('keyup',e=>{
    photo.key(e,false)
    keys.delete(e.code)
    if(e.code==='Space'||e.code==='Enter')press.end(e.code,e.timeStamp)
  })
  window.addEventListener('blur',reset)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()})
  const canvas=document.querySelector('#course')
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    if(!photo.on&&!game.help&&!drag&&e.deltaY)r.changeClub(Math.sign(e.deltaY))
  },{passive:false})
  canvas.addEventListener('pointerdown',e=>{
    if(photo.on||game.help||drag||press.source||e.button!==0||!e.isPrimary)return
    game.sound?.resume()
    if(r.state!=='aim'){r.advance();return}
    canvas.setPointerCapture(e.pointerId)
    drag=new AimDrag(e,r,canvas.clientWidth,canvas.clientHeight)
  })
  canvas.addEventListener('pointermove',e=>drag?.apply(e,r))
  canvas.addEventListener('pointerup',e=>{
    if(drag?.id!==e.pointerId)return
    // A final coalesced move can arrive with pointerup on mobile.
    drag.apply(e,r)
    const tap=!drag.moved
    drag=null
    if(tap){
      start('tap',e.timeStamp)
      press.end('tap',e.timeStamp)
    }
  })
  const cancelDrag=e=>{if(drag?.id===e.pointerId)drag=null}
  canvas.addEventListener('pointercancel',cancelDrag)
  canvas.addEventListener('lostpointercapture',cancelDrag)
  const button=(id,action)=>document.querySelector('#'+id).addEventListener('click',action)
  button('help',help)
  button('resume',help)
  button('pin',()=>{if(r.address)r.scout=!r.scout})
  button('club',()=>r.changeClub(r.club.index===13?-13:1))
  button('style',()=>r.changeType())
  const meter=document.querySelector('#meter')
  const source=e=>'meter-'+e.pointerId
  meter.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||press.source||drag||game.help)return
    meter.setPointerCapture(e.pointerId)
    if(r.state==='aim')stick=new SwingStick(e,meter.clientWidth/2)
    start(source(e),e.timeStamp)
  })
  meter.addEventListener('pointermove',e=>{
    if(!stick)return
    // The device may report several positions between two frames.
    const moves=e.getCoalescedEvents?.()??[]
    for(const move of moves.length?moves:[e]){
      const stroke=stick.move(move)
      if(!stick.drawn)continue
      if(press.source)press.cancel()
      if(!stroke){r.draw(stick.depth);continue}
      const {error}=skills[game.settings?.skill]??skills.standard
      r.swing({tempo:1+(stroke.tempo-1)*Math.min(1,.45+error*.55),path:stroke.path*error,face:stroke.face*error})
      stick=null
      return
    }
  })
  meter.addEventListener('pointerup',e=>{
    if(stick?.drawn){cancelPress(e);return}
    stick=null
    press.end(source(e),e.timeStamp)
  })
  const cancelPress=e=>{
    if(stick?.id===e.pointerId){
      if(stick.drawn&&r.state==='charge')r.setState('aim')
      stick=null
    }
    if(press.source===source(e))press.cancel()
  }
  meter.addEventListener('pointercancel',cancelPress)
  meter.addEventListener('lostpointercapture',cancelPress)
  const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
  return (dt,now)=>{
    if(photo.on){photo.update(dt);return}
    press.sync(now)
    if(game.help||drag||r.state!=='aim')return
    const fine=keys.has('ShiftLeft')||keys.has('ShiftRight')
    const s=dt*(fine?.23:1)
    const yaw=axis('ArrowRight','ArrowLeft')||axis('KeyD','KeyA')
    const power=axis('ArrowUp','ArrowDown')||axis('KeyW','KeyS')
    const shape=axis('KeyL','KeyJ'),loft=axis('KeyI','KeyK')
    if(yaw||power||shape||loft)r.adjust(yaw*s*(r.putt?.158:.34),power*s*(r.putt?.09:.34),shape*s*35,loft*s*14)
  }
}
