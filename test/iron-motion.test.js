import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Line3,PerspectiveCamera,Scene,Vector3} from 'three'
import {clubs,RADIUS} from '../src/game/physics.js'
import {Round} from '../src/game/round.js'
import {Replay} from '../src/game/replay.js'
import {cameraPose} from '../src/render/director.js'
import {Golfer} from '../src/render/golfer.js'
import {swingPose} from '../src/render/swing.js'

const rig=JSON.parse(readFileSync(new URL('../public/assets/player.json',import.meta.url)))
const v=(...xyz)=>new Vector3(...xyz)

test('the long and middle irons lower together while the nine iron turns in the glove',()=>{
  const r=new Round(),replay=new Replay(r)
  const actor=new Golfer(new Scene(),{rig,geometry:{}},true)
  const lens=new PerspectiveCamera(36,16/9,.04,3000)
  // Cap, glove and either hosel or butt, measured at 640 x 360.
  // The hand obscures the head as the player changes his hold.
  const marks=[
    [6631,293,148,246,135],
    [6669,281,164,246,166,338,190],
    [6707,279,178,241,193,309,126],
    [6755,275,190,214,267],
    [10879,291,145,245,136,222,80],
    [10926,300,178,263,185,354,201],
    [10976,293,191,249,241,248,154],
    [37416,291,145,245,137,223,78],
    [37440,280,165,242,171,336,191],
    [37467,285,197,247,201,341,222],
    [37485,278,198,232,224,239,140],
    [37503,266,197,210,235,206,185],
    [37512,263,198,216,272,220,351],
    [37520,262,198,227,303,218,222],
    [37540,257,193,227,296,157,297],
    [37562,255,188,221,292,150,318]
  ]
  for(const [f,x,y,u,w,tx,ty] of marks){
    replay.seek(f)
    assert.equal(cameraPose(lens,r),true)
    const height=r.course.height(r.origin.x,r.origin.z)
    const p=swingPose(r.swingTime,r.club,r.type,r.power,r.origin.y-height,false,
      r.predicted.launchSpeed,r.predicted.launchLoft,r.predicted.launchYaw)
    actor.update(r.origin,r.aim,r.club,r.type,r.swingTime,r.power,height,p,r.course)
    actor.root.updateMatrixWorld(true)
    const check=(object,local,a,b,limit)=>{
      const q=object.localToWorld(local).project(lens)
      const error=Math.hypot(320*(1+q.x)-a,180*(1-q.y)-b)
      assert.ok(error<limit,'frame '+f+', '+error.toFixed(2)+' pixels')
    }
    check(actor.bones.head,v(0,.141,.017),x,y,12)
    check(actor.bones.handL,v(),u,w,10)
    if(tx!=null)check(actor.club,v(0,f>=37512?-.132:.722,0),tx,ty,19)
    if(f===6707||f===10976)assert.equal(p.release,0)
    if(f>=37485)assert.equal(p.release,1)
  }
})

test('the club stays on the palm and clears the head and hip throughout the carry',()=>{
  const actor=new Golfer(new Scene(),{rig,geometry:{}},true)
  const ball=v(0,RADIUS,0)
  for(const i of [2,5,8,10]){
    const club=clubs[i]
    const loc=k=>actor.bones[k].getWorldPosition(v())
    let old
    for(let tick=0;tick<=158*8;tick++){
      const time=tick/240
      const p=swingPose(time,club,'Full',.98,RADIUS)
      actor.update(ball,Math.PI/2,club,'Full',time,.98,0,p)
      actor.root.updateMatrixWorld(true)
      const shaft=new Line3(actor.club.localToWorld(v(0,-.132,0)),actor.club.localToWorld(v(0,.72,0)))
      const distance=x=>shaft.closestPointToPoint(x,true,v()).distanceTo(x)
      assert.ok(distance(loc('head'))>.124)
      assert.ok(distance(loc('pelvis'))>.142)
      assert.ok(distance(loc('handL'))<.011)
      if(!p.release)assert.ok(distance(loc('handR'))<.011)
      if(i===8&&tick>=96*8)assert.ok(loc('handL').distanceTo(shaft.end)<.124)
      if(old){
        assert.ok(old.start.distanceTo(shaft.start)*240<15)
        assert.ok(old.end.distanceTo(shaft.end)*240<53)
      }
      old=shaft
    }
  }
})
