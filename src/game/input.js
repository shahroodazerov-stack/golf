import { lastFrame, highlightRange } from './replay.js'
import {clamp} from './physics.js'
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
  const keys=new Set()
  let drag=null
  function start() {
    if(game.help){game.toggleHelp();return}
    game.sound?.resume()
    if(r.address)r.begin()
    else r.advance()
  }
  function release(face=0,path=0) {
    if(!game.help)r.release(face,path)
  }
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return
    if(e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault()
    if(e.repeat)return
    keys.add(e.code)
    if(['Escape','KeyH','Slash'].includes(e.code))game.toggleHelp()
    else if(!game.help){
      switch(e.code){
        case 'Space':case 'Enter':start();break
        case 'KeyQ':r.changeClub(-1);break
        case 'KeyE':r.changeClub(1);break
        case 'KeyC':r.changeType();break
        case 'KeyV':case 'KeyZ':if(r.address)r.scout=!r.scout;break
        case 'KeyM':game.toggleSound();break
      }
    }
  })
  window.addEventListener('keyup',e=>{
    keys.delete(e.code)
    if(e.code==='Space'||e.code==='Enter')release()
  })
  window.addEventListener('blur',()=>{
    keys.clear()
    drag=null
    if(r.state==='charge')r.setState('aim')
  })
  const canvas=document.querySelector('#course')
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    if(!game.help)r.changeClub(Math.sign(e.deltaY))
  },{passive:false})
  canvas.addEventListener('pointerdown',e=>{
    if(game.help||drag||e.button!==0)return
    canvas.setPointerCapture(e.pointerId)
    if(!r.address){r.advance();return}
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,aim:r.aim,power:r.power}
  })
  canvas.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return
    const dx=(e.clientX-drag.x)/innerWidth,dy=(e.clientY-drag.y)/innerHeight
    if(!drag.moved&&Math.abs(dx)+Math.abs(dy)<.009)return
    drag.moved=true
    r.adjust(drag.aim+dx*(r.putt?.44:1.1)-r.aim,clamp(drag.power-dy,.002,1)-r.power)
  })
  canvas.addEventListener('pointerup',e=>{
    if(drag?.id!==e.pointerId)return
    if(!drag.moved){start();release()}
    drag=null
  })
  canvas.addEventListener('pointercancel',()=>drag=null)
  const button=(id,action)=>document.querySelector('#'+id).addEventListener('click',action)
  button('help',()=>game.toggleHelp())
  button('resume',()=>game.toggleHelp())
  button('pin',()=>{if(r.address)r.scout=!r.scout})
  button('club',()=>r.changeClub(r.club.index===13?-13:1))
  button('style',()=>r.changeType())
  const meter=document.querySelector('#meter')
  meter.addEventListener('pointerdown',e=>{meter.setPointerCapture(e.pointerId);start()})
  meter.addEventListener('pointerup',()=>release())
  meter.addEventListener('pointercancel',()=>{if(r.state==='charge')r.setState('aim')})
  const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
  return dt=>{
    if(game.help||r.state!=='aim')return
    const s=dt*(keys.has('ShiftLeft')?.23:1)
    const yaw=axis('ArrowRight','ArrowLeft')||axis('KeyD','KeyA')
    const power=axis('ArrowUp','ArrowDown')||axis('KeyW','KeyS')
    const shape=axis('KeyL','KeyJ'),loft=axis('KeyI','KeyK')
    if(yaw||power||shape||loft)r.adjust(yaw*s*(r.putt?.158:.34),power*s*(r.putt?.09:.34),shape*s*35,loft*s*14)
  }
}
