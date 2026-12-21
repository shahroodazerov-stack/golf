import * as T from 'three'
import './style.css'
import { Round } from './game/round.js'
import { broadcastAt } from './game/broadcast.js'
import {Clubhouse,createMenuArt} from './render/clubhouse.js'
import { Broadcast } from './render/broadcast.js'
import { Replay } from './game/replay.js'
import { RADIUS,clamp } from './game/physics.js'
import { controls } from './game/input.js'
import { terrain, shadeMap } from './render/terrain.js'
import { lighting, forest, preloadForest, ocean } from './render/landscape.js'
import { courseLight, onPeninsulaTee, teeAdaptation } from './render/shadows.js'
import { PinFlag } from './render/flag.js'
import { mesh,disposeScene } from './render/common.js'
import { loadPlayer, Golfer } from './render/golfer.js'
import { walkIn, fourthWalk, seventeenthWalk, eighthWalk, handoff, Caddie } from './render/opening.js'
import { swingPose, shotPose, woodAddress } from './render/swing.js'
import { watchPutt } from './render/putt-reaction.js'
import { aceSalute, finishWalk, turnPose, fistPump, salute, pitchReaction } from './render/turn.js'
import { firstReaction, isFirstReaction } from './render/first-reactions.js'
import { eagleWalk } from './render/highlight.js'
import { Tracer } from './render/guide.js'
import { WaterImpact } from './render/water-impact.js'
import { SandSpray } from './render/sand.js'
import { cameraPose } from './render/director.js'
import { coast } from './render/coast.js'
import { foreground, greenRough } from './render/vegetation.js'
import { gallery,galleryReaction,loadFans } from './render/gallery.js'
import { PortraitLens } from './render/focus.js'
import { Dissolve } from './render/dissolve.js'
import { Sound } from './audio/sound.js'
import { HUD } from './ui/hud.js'

const params=new URLSearchParams(location.search)
const renderer=new T.WebGLRenderer({canvas:document.querySelector('#course'),antialias:true,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,16/9,.04,3000)
const round=new Round(clamp(Math.round(+params.get('hole'))||1,1,18))
const portraits=new PortraitLens()
const hud=new HUD()
const sound=new Sound()
const game={round,scene,camera,renderer,hud,sound,help:false,draw,
  syncSound(){
    sound.pause(this.help||!!this.replay?.paused)
  },
  toggleSound(){
    sound.toggle()
    hud.ui.sound.textContent=sound.enabled?'Sound on':'Sound off'
  },
  toggleHelp(){
    this.help=!this.help
    hud.ui.instructions.hidden=!this.help
    this.syncSound()
    if(this.help && round.state==='charge')round.setState('aim')
  }
}
const playback=params.has('replay') || (params.has('frame') && round.hole===1)
if(playback){
  preloadForest()
  game.replay=new Replay(round)
  game.dissolve=new Dissolve(renderer.domElement)
  game.replay.seek(params.has('frame') ? Number(params.get('frame'))||0 : 0)
  game.seek=frame=>{
    if(!Number.isFinite(frame))return
    sound.clear()
    game.replay.seek(frame)
    draw()
    round.events.length=0
    game.syncSound()
  }
}
const input=controls(game)
let golfer,ground,waves,light,ball,tracer,sandSpray,splash,course,flag,shade
const [asset,fans,trunk,rocks]=await Promise.all([loadPlayer(),loadFans(),fetch(import.meta.env.BASE_URL+'assets/trunk.json').then(r=>r.json()),fetch(import.meta.env.BASE_URL+'assets/outcrop.json').then(r=>r.json())])
let crowd,caddie,insert

function build(){
  if(course){
    golfer.skeleton.dispose()
    caddie?.actor.skeleton.dispose()
    shade.map.dispose()
    disposeScene(scene)
  }
  const c=course=round.course
  light=lighting(scene,c)
  golfer=new Golfer(scene,asset)
  caddie=game.replay && [1,4,6,8,16,17].includes(c.number) ? new Caddie(scene,asset) : null
  shade=shadeMap(c)
  forest(scene,c,shade)
  foreground(scene,c,trunk)
  if(c.number===6||c.number===12||c.number===16)greenRough(scene,c)
  crowd=gallery(scene,c,fans,shade)
  ground=terrain(scene,c,shade)
  waves=ocean(scene,c,light.userData.direction)
  coast(scene,c,rocks)
  tracer=new Tracer(scene)
  sandSpray=new SandSpray(scene)
  splash=undefined
  ball=mesh(scene,new T.SphereGeometry(RADIUS,32,20),0xfffef9)

  flag=new PinFlag(scene,c)
  Object.assign(game,{golfer,c})
}

function resize(){
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65,2160/innerWidth))
  renderer.setSize(innerWidth,innerHeight)
  camera.aspect=innerWidth/innerHeight
  camera.updateProjectionMatrix()
}
window.addEventListener('resize',resize)
resize()
build()
function cutaway(name){
  return name==='club'?new Clubhouse(asset):new Broadcast(name,fans,rocks,trunk)
}
const firstView=broadcastAt(round.replay?.frame)
if(firstView?.name&&!firstView.course)insert=cutaway(firstView.name)

function draw(){
  game.dissolve?.update(game.replay,renderView)
  renderView(true)
}

function renderView(showOverlay){
  const cue=broadcastAt(round.replay?.frame)
  if(insert && insert.name!==cue?.name){
    insert.dispose()
    insert=null
  }
  if(cue?.name==='results'||cue?.name==='club'){
    if(course!==round.course)build()
    hud.art??=createMenuArt(renderer,scene,course,golfer)
  }
  if(cue?.name&&!cue.course){
    insert??=cutaway(cue.name)
    insert.update(camera,cue)
    if(showOverlay)hud.update(round,camera,cue)
    portraits.release()
    renderer.render(insert.scene,camera)
    return
  }
  if(course!==round.course)build()
  const r=game.replay?.view??round,c=course
  const clip=r.replay?.highlight
  const player=cameraPose(camera,r)
  if(crowd.teeStand){
    const frame=r.replay?.frame
    const under=clip?.scene==='retake'&&!r.replay.alternate&&frame>=38233
    crowd.teeStand.visible=!(frame>=36959&&frame<37222)
    crowd.greenStand.visible=!under
    crowd.seats.visible=under
  }
  let height=c.height(r.origin.x,r.origin.z)
  if(r.type==='Splash'&&r.lie==='Bunker'){
    const stance=c.height(r.origin.x-.962*Math.cos(r.aim),r.origin.z-.962*Math.sin(r.aim))
    height+=clamp(stance-height,-.27,.074)
  }
  golfer.root.visible=player
  const frame=r.replay?.frame
  caddie?.update(r,frame)
  const exchange=frame>=17209&&frame<17365
  let pose
  const finish=frame>=36372&&frame<36605
  const openingReaction=isFirstReaction(frame)
  const inShade=openingReaction&&frame<2273
  const afterPitch=frame>=33444&&frame<33656
  const ace=frame>=37694&&frame<37922
  if(openingReaction)pose=firstReaction(r,frame)
  else if(ace)pose=aceSalute(r,frame)
  else if(frame>=36959&&frame<37222)pose=seventeenthWalk(r,frame)
  else if(finish)pose=finishWalk(r,frame)
  else if(afterPitch)pose=pitchReaction(r,frame-33444)
  else if(frame>=28625&&frame<28899)pose=salute(r,frame-28625)
  else if(frame>=28048&&frame<28199)pose=fistPump(r,frame-28048)
  else if(frame>=22374&&frame<22521)pose=fistPump(r,frame-22374)
  else if(frame>=20635&&frame<20832)pose=turnPose(r,frame)
  else if(frame>=19978&&frame<20066)pose=watchPutt(r,frame)
  else if(exchange)pose=handoff(r,frame)
  else if(frame>=15739&&frame<15952)pose=eighthWalk(r,frame)
  else if(r.tapIn)pose=swingPose(r.swingTime,r.club,r.type,r.power,r.origin.y-height,true)
  else if(clip?.scene==='walk')pose=eagleWalk(r,clip.age)
  else if(frame<178)pose=walkIn(r,frame)
  else if(frame>=178&&frame<343||frame>=451&&frame<473)pose=woodAddress(frame,r.club,r.power,r.origin.y-height)
  else if(frame>=8312&&frame<8486)pose=fourthWalk(r,frame)
  const time=r.swingTime+(r.type==='Splash'&&r.state==='result'?r.elapsed:0)
  if(player){
    pose??=shotPose(r,time,height)
    golfer.update(r.origin,r.aim,r.club,r.type,time,r.power,height,pose,c)
    const u=r.origin.x-c.pin.x,v=c.pin.z-r.origin.z
    const edge=.537*u+.844*v-.54*(.844*u-.537*v)+2.4
    const shade=c.number===1&&r.distance<22&&edge<0
    const downNinth=c.number===9&&r.putt&&Math.cos(r.aim)<-.76
    const backlit=c.number===15&&r.type!=='Chip'&&!afterPitch
    const finalExposure=r.tapIn?1.21:r.putt?(v>0?.23:.186):r.lie==='Tee Box'?.146:.321
    if(onPeninsulaTee(r))golfer.setExposure(.815/(1-.48*teeAdaptation(r)),.51)
    // A backlit player still casts a shadow across the short grass.
    else if(backlit)golfer.setExposure(r.putt?.162:.119,1.06,true)
    else golfer.setExposure(openingReaction?(inShade?.514:.98):c.number===18?finalExposure:ace?.94:c.number===17?.57:finish?.94:c.number===16?(r.type==='Chip'?.96:r.lie==='Tee Box'?.49:.26):downNinth?.344:c.number===15?(r.type==='Chip'?1.14:1.01):c.number===14?(r.lie==='Tee Box'?.23:.52):c.number===11&&!r.putt?.49:c.number===6&&r.lie==='Tee Box'?.069:c.number===3?(r.lie==='Tee Box'?.356:r.lie==='Fairway'?.198:.115):shade?.072:1)
  }
  const onBank=courseLight(light,r,cue,player)
  if(c.number===1){
    light.color.setHex(inShade?0xb4ceff:openingReaction?0xffddb2:0xffebca)
    scene.fog.density=inShade?.006:openingReaction?.003:.00085
    if(openingReaction){
      const direction=light.userData.direction
      if(inShade)direction.set(.72,.61,.38)
      else direction.set(-.68,.22,.642)
      light.target.position.copy(pose.origin)
      light.position.copy(direction.normalize()).multiplyScalar(72).add(light.target.position)
      light.intensity=inShade?2.55:7.9
    }
  }
  if(cue?.name==='lastGreen'){
    const direction=light.userData.direction.set(-.46+.04*cue.age/240,.197-.039*cue.age/240,-.868).normalize()
    light.target.position.set(c.turn+22.3,c.rise,c.pin.z-2.2)
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
  }
  if(r.hole===10&&r.lie==='Tee Box'&&!player&&r.ball&&!r.scout){
    const direction=light.userData.direction.set(.671,.231,.705).normalize()
    light.position.copy(direction).multiplyScalar(72).add(camera.position)
    light.target.position.copy(camera.position)
  }
  if(frame>=28625&&frame<28899||frame>=28048&&frame<28199){
    const direction=light.userData.direction.set(.33,.31,-.84).normalize()
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
    light.intensity=5.23
  }
  if(frame>=20635&&frame<20832){
    const direction=light.userData.direction.set(.36,.34,.87).normalize()
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
    light.intensity=6.41
  }
  if(afterPitch){
    const direction=light.userData.direction.set(-.41,.338,-.96).normalize()
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
    light.intensity=8.32
  }
  if(finish){
    const direction=light.userData.direction.set(.84,.36,.63).normalize()
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
    light.intensity=6.7
  }
  if(ace){
    const direction=light.userData.direction.set(.94,.33,-.23).normalize()
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
    light.intensity=6.8
  }
  if(clip?.scene==='walk'){
    const direction=light.userData.direction.set(.85,.39,.54).normalize()
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
    light.intensity=5.67
  }
  ground.lightDir.value.copy(light.userData.direction)
  ball.position.copy(r.current)
  const wet=r.ball?.phase==='penalty'&&r.ball.lie==='Water'
  ball.visible=!wet&&!exchange&&!openingReaction&&r.ball?.phase!=='holed'
  if(wet)splash??=new WaterImpact(scene)
  if(splash)splash.update(wet?r.ball:null,r.elapsed,renderer.domElement.height)
  if(pose?.retrieved){
    ball.visible=true
    const hand=golfer.bones[pose.ballHand??'handR']
    hand.localToWorld(finish?ball.position.set(-.032,.021,.041):ball.position.set(0,pose.relaxed?-.025:.036,.026))
  }
  ball.scale.setScalar(clamp(camera.position.distanceTo(ball.position)*.086,1,4))
  ground.ball.value.copy(ball.position)
  ground.rollShadow.value=Number(c.number===2&&r.putt||onBank)
  ball.castShadow=!ground.rollShadow.value
  // Keep the break lines under the putter through the backswing. They
  // clear over the final recorded frame before the club meets the ball.
  const readGreen=!(frame>=24143&&frame<24422||frame>=31018&&frame<31296)&&!clip
  const grid=r.address&&(r.scout&&r.distance<225||r.distance<28)
  const windingUp=r.state==='swing'&&r.distance<28
  ground.gridForward.value.set(c.pin.x-r.origin.x,c.pin.z-r.origin.z).normalize()
  ground.showGrid.value=!readGreen?0:grid?1:windingUp?clamp(-30*r.swingTime,0,1):0
  ground.clock.value=r.time
  flag.update(r.time,!openingReaction&&!exchange&&!r.putt&&cue?.name!=='bluff'&&cue?.name!=='lastGreen'&&(clip?.scene!=='walk'||clip.reverse),c.number===1&&r.type==='Chip')
  ground.pinShade.value=Number((c.number===6||c.number===9||c.number===17)&&flag.root.visible)
  if((c.number===9||c.number===17)&&flag.root.visible)flag.tip(ground.fly.value)
  if(waves)waves.value=r.time
  crowd.time.value=r.time
  crowd.cheer.target.value.copy(r.current)
  crowd.cheer.value=ace||clip?.scene==='walk'?1:galleryReaction(r)
  tracer.update(r,camera)
  sandSpray.update(r,renderer.domElement.height)
  if(exchange||cue?.name||frame>=15739&&frame<16053||clip&&!r.ball)tracer.mesh.visible=false
  if(showOverlay)hud.update(r,camera,cue)
  if(openingReaction||afterPitch||ace){
    portraits.render(renderer,scene,camera,golfer.bones.head,openingReaction?8.2:afterPitch?10.5:9)
  }else{
    portraits.release()
    renderer.render(scene,camera)
  }
}

let last
function animate(now) {
  const dt=last?Math.min(.25,(now-last)/1000):0
  last=now
  if(game.help)return
  if(game.replay)game.replay.tick(dt)
  else {
    round.tick(dt)
    input(dt,now)
  }
  game.syncSound()
  sound.tick(round)
  draw()
}
function ready(){
  T.DefaultLoadingManager.onLoad=()=>{if(params.has('still')||game.replay?.paused)draw()}
  document.querySelector('#loading').hidden=true
  if(!playback && params.has('frame')){
    round.fire()
    round.tick(Math.max(0,(Number(params.get('frame'))-473)/30))
  }
  if(params.has('scout'))round.scout=true
  draw()
  round.events.length=0
  window.golf=game
  if(!params.has('still'))renderer.setAnimationLoop(animate)
}
T.DefaultLoadingManager.onLoad=ready
