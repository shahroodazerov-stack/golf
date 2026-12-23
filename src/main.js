import * as T from 'three'
import './style.css'
import { Round } from './game/round.js'
import { broadcastAt } from './game/broadcast.js'
import {Clubhouse,createMenuArt} from './render/clubhouse.js'
import { Broadcast } from './render/broadcast.js'
import { Replay } from './game/replay.js'
import { RADIUS,clamp, smooth } from './game/physics.js'
import { controls } from './game/input.js'
import { terrain, shadeMap } from './render/terrain.js'
import { lighting, forest, ocean } from './render/landscape.js'
import { courseLight, onPeninsulaTee, teeAdaptation } from './render/shadows.js'
import { PinFlag } from './render/flag.js'
import { disposeScene } from './render/common.js'
import { loadPlayer, Golfer } from './render/golfer.js'
import { walkIn, fourthWalk, seventeenthWalk, eighthWalk, handoff, Caddie } from './render/opening.js'
import { lengthen, playedPose, swingPose, woodAddress } from './render/swing.js'
import { watchPutt } from './render/putt-reaction.js'
import { aceSalute, finishWalk, turnPose, fistPump, salute, pitchReaction } from './render/turn.js'
import { firstReaction, isFirstReaction } from './render/first-reactions.js'
import { eagleWalk } from './render/highlight.js'
import { Tracer } from './render/guide.js'
import { WaterImpact } from './render/water-impact.js'
import { SandSpray } from './render/sand.js'
import { Debris } from './render/debris.js'
import { golfBall } from './render/ball.js'
import { enliven } from './render/life.js'
import { Swoosh } from './render/swoosh.js'
import { LiveStroke } from './render/stroke.js'
import { Footwork } from './render/footwork.js'
import { Moments } from './render/moments.js'
import { cameraPose } from './render/director.js'
import { coast } from './render/coast.js'
import { scrub } from './render/scrub.js'
import { foreground } from './render/vegetation.js'
import { gallery,galleryReaction,loadFans } from './render/gallery.js'
import { Pipeline } from './render/pipeline.js'
import { preloadSkies, sunlight } from './render/sky.js'
import { clearSight, loadGrove, raise, solids } from './render/trees.js'
import { World, preloadGround } from './render/world.js'
import { Dissolve } from './render/dissolve.js'
import { Sound } from './audio/sound.js'
import { HUD } from './ui/hud.js'
import { LiveHud } from './ui/live.js'
import { SpeedTest, address, visits } from './ui/speed.js'
import { Grove } from './game/grove.js'
import { loadSettings, saveSettings, loadRound, saveRound, recordBest, skills } from './game/settings.js'
import { PhotoMode } from './render/photo.js'
import { Governor } from './render/governor.js'

const params=new URLSearchParams(location.search)
// The pipeline resolves its own multisampled surface before the last pass.
const renderer=new T.WebGLRenderer({canvas:document.querySelector('#course'),antialias:false,powerPreference:'high-performance'})
renderer.info.autoReset=true
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,16/9,.04,3000)
const settings=loadSettings()
const playback=params.has('replay') || (params.has('frame') && (+params.get('hole')||1)===1)
// A round played live has its own weather. The recorded one keeps its own.
const weather=()=>({wind:settings.wind,ground:settings.ground,green:settings.green,seed:Number(params.get('seed'))||1+Math.floor(Math.random()*1e6)})
const round=new Round(clamp(Math.round(+params.get('hole'))||1,1,18),playback||params.has('frame')?null:weather())
const saved=!playback&&!params.has('hole')&&!params.has('frame')?loadRound():null
if(saved)round.restore(saved)
const quality=params.get('quality')??(settings.quality==='auto'?'high':settings.quality)
const pipeline=new Pipeline(renderer,quality)
// Auto follows the machine. Stills and named tiers stay as they are.
const governor=settings.quality==='auto'&&!params.has('quality')&&!params.has('still')?new Governor():null
const hud=new HUD()
const sound=new Sound()
const game={round,scene,camera,renderer,pipeline,hud,sound,help:false,draw,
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
if(!playback){
  game.settings=settings
  game.photo=new PhotoMode(game)
  game.live=new LiveHud(settings,{
    change(key,value){
      settings[key]=value
      saveSettings(settings)
      if(key==='quality'&&!params.has('quality')){keep();location.reload();return}
      if(key!=='skill'&&key!=='quality'&&round.day)round.setConditions({...round.conditions,[key]:value})
      keep()
      draw()
    },
    restart(){
      saveRound(null)
      location.href=location.pathname
    },
    measure(){
      keep()
      location.search=address(0)
    }
  })
  game.choose=(key,value)=>{
    settings[key]=value
    saveSettings(settings)
  }
}
function keep(){
  if(!playback&&!params.has('hole')&&!params.has('frame'))saveRound(round.save())
}
if(playback){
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
let golfer,ground,waves,light,ball,tracer,sandSpray,debris,swoosh,splash,course,flag,shade
const [asset,fans,rocks]=await Promise.all([loadPlayer(),loadFans(),fetch(import.meta.env.BASE_URL+'assets/outcrop.json').then(r=>r.json()),loadGrove()])
let crowd,caddie,insert
const hand=new LiveStroke(),feet=new Footwork(),moments=new Moments()
preloadSkies()
preloadGround()

function build(){
  if(course){
    golfer.skeleton.dispose()
    caddie?.actor.skeleton.dispose()
    shade.map.dispose()
    pipeline.world.field.detach()
    World.release(scene)
    disposeScene(scene)
  }
  const c=course=round.course
  scene.userData.coastal=!!c.coast
  light=lighting(scene,c)
  golfer=new Golfer(scene,asset)
  caddie=game.replay && [1,4,6,8,16,17].includes(c.number) ? new Caddie(scene,asset) : null
  shade=shadeMap(c)
  forest(scene,c)
  foreground(scene,c)
  crowd=gallery(scene,c,fans,shade)
  ground=terrain(scene,c,shade)
  waves=ocean(scene,c,light.userData.direction)
  coast(scene,c,rocks)
  scrub(scene,c)
  const stand=raise(scene)
  if(round.day)round.plant(stand&&solids?new Grove(solids,stand.trees):null)
  tracer=new Tracer(scene)
  sandSpray=new SandSpray(scene)
  debris=new Debris(scene)
  swoosh=new Swoosh(scene)
  splash=undefined
  ball=golfBall(scene)

  flag=new PinFlag(scene,c)
  Object.assign(game,{golfer,c})
}

function resize(){
  renderer.setPixelRatio(Math.min(devicePixelRatio,pipeline.tier.ratio,2160/innerWidth))
  renderer.setSize(innerWidth,innerHeight)
  camera.aspect=innerWidth/innerHeight
  camera.updateProjectionMatrix()
}
window.addEventListener('resize',resize)
resize()
build()
function cutaway(name){
  return name==='club'?new Clubhouse(asset):new Broadcast(name,fans,rocks)
}
const firstView=broadcastAt(round.replay?.frame)
if(firstView?.name&&!firstView.course)insert=cutaway(firstView.name)

function draw(){
  game.dissolve?.update(game.replay,renderView)
  renderView(true)
}

let felt,feel
const windOf=day=>{
  if(felt!==day){felt=day;feel=(point,time,out)=>day.at(point,time,out)}
  return feel
}
const staff=new T.Vector3(),air=new T.Vector3(),breeze=new T.Vector2()
function renderView(showOverlay){
  const cue=broadcastAt(round.replay?.frame)
  if(insert && insert.name!==cue?.name){
    insert.dispose()
    insert=null
  }
  if(cue?.name==='results'||cue?.name==='club'){
    if(course!==round.course)build()
    hud.art??=createMenuArt(pipeline,scene,course,golfer,light)
  }
  if(cue?.name&&!cue.course){
    insert??=cutaway(cue.name)
    insert.update(camera,cue)
    if(showOverlay)hud.update(round,camera,cue)
    pipeline.render(insert.scene,camera,{light:sunOf(insert.scene),dt:step,time:round.time,haze:insert.scene.userData.haze??1,automatic:insert.name==='club'?.4:1})
    return
  }
  if(course!==round.course){
    build()
    governor?.hold()
  }
  const r=game.replay?.view??round,c=course
  const clip=r.replay?.highlight
  let player=cameraPose(camera,r)
  const moment=moments.update(r,camera,light.userData.direction)
  if(moment)player=true
  game.eye?.(camera,c)
  clearSight(game.photo?.on?null:r)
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
  // Three walks end at the ball without a cut. Ease into the address there.
  const settled=[178,8486,15952].reduce((w,f)=>frame>=f&&frame<f+20?smooth(0,20,frame-f):w,1)
  const finish=frame>=36372&&frame<36605
  const openingReaction=isFirstReaction(frame)
  const inShade=openingReaction&&frame<2273
  const afterPitch=frame>=33444&&frame<33656
  const ace=frame>=37694&&frame<37922
  if(moment)pose=moment
  else if(openingReaction)pose=firstReaction(r,frame)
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
  else if(r.tapIn&&(r.replay||r.state==='aim'))pose=swingPose(r.swingTime,r.club,r.type,r.power,r.origin.y-height,true)
  else if(clip?.scene==='walk')pose=eagleWalk(r,clip.age)
  else if(frame<178)pose=walkIn(r,frame)
  else if(frame>=178&&frame<343||frame>=451&&frame<473)pose=lengthen(woodAddress(frame,r.club,r.power,r.origin.y-height),-1,r.club,r.type,settled)
  else if(frame>=8312&&frame<8486)pose=fourthWalk(r,frame)
  const played=r.swingTime+(r.type==='Splash'&&r.state==='result'?r.elapsed:0)
  if(player){
    const stroke=!pose
    if(stroke&&!r.replay)pose=hand.pose(r,played,height)
    pose??=playedPose(r,played,height,settled)
    const time=hand.clock(played)
    enliven(pose,r,{live:!r.replay,ball:stroke&&r.ball?r.current:null,root:golfer.root})
    if(!r.replay&&!moment)feet.update(pose,r,height,2.2)
    golfer.update(r.origin,r.aim,r.club,r.type,time,r.power,height,pose,c)
    // Clothes that move need a clock that only runs forward.
    if(r.replay)golfer.sway.rest()
    else golfer.sway.update(r.time,r.day?windOf(r.day):null)
    swoosh.update(r,golfer,played,height,stroke,camera,hand.clock)
  }else swoosh.mesh.visible=false
  courseLight(light,r,cue,player)
  if(c.number===1){
    if(openingReaction){
      const direction=light.userData.direction
      if(inShade)direction.set(.72,.61,.38)
      else direction.set(-.68,.22,.642)
      light.target.position.copy(pose.origin)
      light.position.copy(direction.normalize()).multiplyScalar(72).add(light.target.position)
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
  }
  if(frame>=20635&&frame<20832){
    const direction=light.userData.direction.set(.36,.34,.87).normalize()
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
  }
  if(afterPitch){
    const direction=light.userData.direction.set(-.41,.338,-.96).normalize()
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
  }
  if(finish){
    const direction=light.userData.direction.set(.84,.36,.63).normalize()
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
  }
  if(ace){
    const direction=light.userData.direction.set(.94,.33,-.23).normalize()
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
  }
  if(clip?.scene==='walk'){
    const direction=light.userData.direction.set(.85,.39,.54).normalize()
    light.position.copy(direction).multiplyScalar(72).add(light.target.position)
  }
  sunlight(light)
  ball.position.copy(r.current)
  ball.userData.roll(r)
  const wet=r.ball?.phase==='penalty'&&r.ball.lie==='Water'
  ball.visible=!wet&&!exchange&&!openingReaction&&r.ball?.phase!=='holed'
  if(wet)splash??=new WaterImpact(scene)
  if(splash)splash.update(wet?r.ball:null,r.elapsed,renderer.domElement.height)
  if(pose?.retrieved){
    ball.visible=true
    const hand=golfer.bones[pose.ballHand??'handR']
    hand.localToWorld(finish?ball.position.set(-.032,.021,.041):ball.position.set(0,pose.relaxed?-.025:.036,.026))
  }
  // Draw a distant ball larger than it is. Live cameras see wider than the
  // film, so keep it at .65% of the frame until it nears the cup.
  const wide=r.replay?0:clamp((Math.hypot(ball.position.x-r.course.pin.x,ball.position.z-r.course.pin.z)-4)/12)
  const enlarge=.086+wide*Math.max(0,.0065*Math.tan(camera.fov*Math.PI/360)/RADIUS-.086)
  ball.scale.setScalar(clamp(camera.position.distanceTo(ball.position)*enlarge,1,4+1.5*wide))
  ground.ball.value.copy(ball.position)
  golfer.soles(c,ground.soles.value)
  caddie?.actor.soles(c,ground.soles.value.slice(2))
  // The ground draws the shadow of the ball itself. Without a ball in the
  // picture there must be none.
  if(!ball.visible)ground.ball.value.y-=1000
  ground.ballSize.value=RADIUS*ball.scale.x
  // Keep the break lines under the putter through the backswing. They
  // clear over the final recorded frame before the club meets the ball.
  const readGreen=!(frame>=24143&&frame<24422||frame>=31018&&frame<31296)&&!clip
  const grid=r.address&&(r.scout&&r.distance<225||r.distance<28)
  const windingUp=r.state==='swing'&&r.distance<28
  ground.gridForward.value.set(c.pin.x-r.origin.x,c.pin.z-r.origin.z).normalize()
  const helped=!r.day||skills[settings.skill].help
  ground.showGrid.value=!readGreen||!helped?0:grid?1:windingUp?clamp(-30*r.swingTime,0,1):0
  ground.clock.value=r.time
  flag.update(r.time,!openingReaction&&!exchange&&!r.putt&&cue?.name!=='bluff'&&cue?.name!=='lastGreen'&&(clip?.scene!=='walk'||clip.reverse),c.number===1&&r.type==='Chip'&&!r.day,r.day?.at(staff.copy(c.pin).setY(c.pin.y+2.2),r.time,air))
  ground.pinShade.value=Number(flag.root.visible)
  if(flag.root.visible)flag.tip(ground.fly.value)
  if(waves)waves.value=r.time
  crowd.time.value=r.time
  crowd.cheer.target.value.copy(r.current)
  crowd.cheer.value=ace||clip?.scene==='walk'?1:galleryReaction(r)
  tracer.update(r,camera)
  if(r.day&&(r.state==='swing'||r.address&&!helped))tracer.mesh.visible=false
  sandSpray.update(r,renderer.domElement.height,camera.fov)
  debris.update(r,camera,renderer.domElement.height,ground.scars.value)
  if(exchange||cue?.name||frame>=15739&&frame<16053||clip&&!r.ball)tracer.mesh.visible=false
  if(showOverlay)hud.update(r,camera,cue)
  if(showOverlay)game.live?.update(r,camera)
  const portrait=openingReaction||afterPitch||ace
  if(r.day){
    r.day.at(staff.copy(r.current).setY(r.current.y+1),r.time,air)
    breeze.set(air.x,air.z).multiplyScalar(.14)
  }
  pipeline.render(scene,camera,{light,dt:step,time:r.time,wind:r.day?breeze:undefined,
    focus:game.eye?null:portrait||moment?{object:golfer.bones.head,aperture:openingReaction?3.4:afterPitch?4.2:3.8}:player?{object:golfer.bones.torso,aperture:2.8}:null})
}
function sunOf(scene){
  return scene.userData.light??=scene.children.find(o=>o.isDirectionalLight)
}

// Seconds since the last presented frame. Undefined for a seek or a still,
// which must not carry motion or exposure over from an unrelated view.
let last,step,stage,speed
function animate(now) {
  const span=last?now-last:0,dt=Math.min(.25,span/1000)
  last=now
  speed?.begin(span)
  step=game.replay?.paused?undefined:dt
  if(game.help){
    governor?.hold()
    return
  }
  const change=governor?.sample(span)
  if(change)pipeline.adapt(change)
  if(game.replay)game.replay.tick(dt)
  else {
    if(!game.photo.on)round.tick(dt)
    if(!speed)input(dt,now)
    for(const event of round.events){
      game.live.announce(event,round.time)
      if(event.type==='hit'||event.type==='hole'||event.type==='score')keep()
    }
    if(round.state!==stage){
      stage=round.state
      if(stage==='aim')keep()
      if(stage==='complete'){
        saveRound(null)
        round.best=recordBest(round.score)
      }
    }
  }
  game.syncSound()
  sound.tick(round)
  draw()
  step=undefined
  speed?.end()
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
  if(!playback&&visits[params.get('speed')])speed=new SpeedTest(game,+params.get('speed'))
  if(!params.has('still'))renderer.setAnimationLoop(animate)
}
T.DefaultLoadingManager.onLoad=ready
