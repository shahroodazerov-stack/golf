import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Line3, PerspectiveCamera, Scene, Vector3 } from 'three'
import { clubs, RADIUS } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { cameraPose } from '../src/render/director.js'
import { Golfer } from '../src/render/golfer.js'
import { swingPose } from '../src/render/swing.js'

const rig=JSON.parse(readFileSync(new URL('../public/assets/player.json',import.meta.url)))
const wedge=clubs[12]
const v=(...args)=>new Vector3(...args)
const golfer=()=>new Golfer(new Scene(),{rig,geometry:{}},true)

test('the lob wedge follows the recorded turn on 7, both bunker swings on 12 and the pitch on 14',()=>{
  const r=new Round(),replay=new Replay(r)
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  const actor=golfer()
  // Grip midpoint, then the end of the projected swing ray. Either
  // edge of the metal can extend several pixels past the latter point.
  for(const [frame,gx,gy,tx,ty] of [
    [14572,276,227,295,288],[14575,265,196,214,126],[14578,250,154,203,60],
    [14580,257,188,187,109],[14581,270,212,207,191],[14585,274,204,297,212],
    [14588,253,141,237,57],[14590,244,134,282,97],[14591,242,138,305,127],
    [25754,239,276,321,318],[25756,247,275,335,322],[25763,244,240,237,182],
    [25954,246,273,320,297],[25956,242,261,276,224],[25959,237,232,207,138],
    [30629,261,246,295,313],[30632,255,230,248,230],[30636,250,210,209,144],
    [30642,262,234,296,256],[30647,232,164,205,84],[30648,229,158,202,73]
  ]){
    replay.seek(frame)
    assert.ok(cameraPose(camera,r))
    assert.equal(r.club.index,12)
    const height=r.origin.y-r.course.height(r.origin.x,r.origin.z)+(r.type==='Splash'?.27:0)
    const p=swingPose(r.swingTime,wedge,r.type,r.power,height)
    actor.update(r.origin,r.aim,wedge,r.type,r.swingTime,r.power,r.origin.y-height,p)
    function error(point,x,y){
      actor.root.localToWorld(point).project(camera)
      return Math.hypot(320*(1+point.x)-x,180*(1-point.y)-y)
    }
    assert.ok(error(p.grip.clone(),gx,gy)<4,'hands at '+frame)
    assert.ok(error(p.grip.clone().addScaledVector(p.shaft,p.shaftLength),tx,ty)<7,'tip at '+frame)
  }
})

test('the physical shaft stays clear of the neck and both hands stay in reach',()=>{
  const actor=golfer()
  for(const [type,power,h] of [
    ['Full',.88,RADIUS],['Pitch',.89,RADIUS],['Splash',.68,RADIUS+.27],
    ['Splash',.81,RADIUS+.27],['Splash',1,RADIUS]
  ]){
    const ball=v(0,h,0)
    let previous
    for(let i=-16*8;i<=110*8;i++){
      actor.update(ball,Math.PI/2,wedge,type,i/240,power,0)
      const shaft=new Line3(actor.club.localToWorld(v(0,-.132,0)),actor.club.localToWorld(v(0,.712,0)))
      const {neck,head,handL,handR,upperL,upperR}=actor.bones
      for(const [centre,radius] of [
        [neck.getWorldPosition(v()),.093],[head.getWorldPosition(v()),.124],
        [head.localToWorld(v(0,.055,.009)),.132]
      ]){
        const nearest=shaft.closestPointToPoint(centre,true,v())
        assert.ok(nearest.distanceTo(centre)>radius,type+' at '+i/8)
      }
      for(const [hand,shoulder] of [[handL,upperL],[handR,upperR]]){
        assert.ok(hand.position.distanceTo(shoulder.position)<.694,type+' at '+i/8)
      }
      if(previous)assert.ok(shaft.end.distanceTo(previous)*240<36,type+' at '+i/8)
      previous=shaft.end
    }
  }
})

test('both bunker swings skim the bank and take a shallow cut through the sand',()=>{
  const r=new Round(),replay=new Replay(r),actor=golfer()
  const p=v()
  for(const frame of [25766,25963]){
    replay.seek(frame)
    const ground=r.origin.y-RADIUS-.27
    assert.equal(r.type,'Splash')
    function lowest(offset){
      actor.update(r.origin,r.aim,wedge,r.type,offset/30,r.power,ground)
      actor.root.updateMatrixWorld(true)
      let min=Infinity
      for(const part of actor.club.children.slice(-2)){
        const {position}=part.geometry.attributes
        for(let i=0;i<position.count;i++){
          p.fromBufferAttribute(position,i).applyMatrix4(part.matrixWorld)
          min=Math.min(min,p.y-r.course.height(p.x,p.z))
        }
      }
      return min
    }
    assert.ok(lowest(-16)>.009)
    let min=Infinity
    for(let j=-10;j<=10;j++)min=Math.min(min,lowest(j/20))
    assert.ok(min>-.015&&min<-.003)
    for(const t of [.5,.75,1,1.5,2])assert.ok(lowest(t)>.012)
  }
})
