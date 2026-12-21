import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Line3, PerspectiveCamera, Scene, Vector3 } from 'three'
import { clubs, RADIUS } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { cameraPose } from '../src/render/director.js'
import { Golfer } from '../src/render/golfer.js'
import { shotPose, swingPose } from '../src/render/swing.js'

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

test('the full wedge stance follows the opening of the face and the delivery separates the elbows',()=>{
  const r=new Round(),replay=new Replay(r),actor=golfer()
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  // Approximate elbow and ankle centres in the native 640 by 360 image.
  for(const [frame,left,right,front,back] of [
    [14551,268,269,251,245],[22088,278,279,262,256],
    [22120,284,271,263,258],[35354,258,259,246,239]
  ]){
    replay.seek(frame)
    assert.ok(cameraPose(camera,r))
    const ground=r.course.height(r.origin.x,r.origin.z)
    const p=shotPose(r,r.swingTime,ground)
    actor.update(r.origin,r.aim,r.club,r.type,r.swingTime,r.power,ground,p,r.course)
    const x=bone=>320*(1+actor.bones[bone].getWorldPosition(v()).project(camera).x)
    assert.ok(Math.abs(x('lowerL')-left)<8&&Math.abs(x('lowerR')-right)<6,'arms at '+frame)
    assert.ok(Math.abs(x('footL')-front)<5&&Math.abs(x('footR')-back)<5,'feet at '+frame)
    if(frame===22120)assert.ok(x('lowerL')-x('lowerR')>8)
  }
})

test('both palms turn with the lob wedge through impact and the trail hand releases smoothly',()=>{
  const r=new Round(),replay=new Replay(r),actor=golfer()
  for(const frame of [14583,22120,30640,35386]){
    replay.seek(frame)
    const {club,type,power,origin,aim,course}=r
    const ground=course.height(origin.x,origin.z),previous={}
    for(let i=-16*8;i<=130*8;i++){
      const t=i/240
      actor.update(origin,aim,club,type,t,power,ground,shotPose(r,t,ground))
      for(const side of ['L','R']){
        const {bone,closed}=actor.hands[side]
        const q=bone.quaternion.clone().multiply(closed.quaternion)
        const arm=actor.bones['upper'+side].position.distanceTo(bone.position)
        assert.ok(arm<.695,'reach at '+frame+' + '+i/8)
        // Use rotation per 30 Hz source frame, sampled at physics rate.
        if(previous[side]){
          const speed=previous[side].angleTo(q)*8*180/Math.PI
          assert.ok(speed<(i>34*8?15:67),'wrist at '+frame+' + '+i/8)
        }
        previous[side]=q
      }
    }
  }
})

test('the longer turn on 10 and the compact takeaway on 16 meet the same delivery arc',()=>{
  const r=new Round(),replay=new Replay(r),actor=golfer()
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  // Estimated grip and end of the swing ray in the 640 by 360 image.
  // Use the metal shaft itself for the last frame before contact.
  for(const [frame,gx,gy,tx,ty] of [
    [22108,285,219,298,276],[22111,277,189,222,107],[22113,265,156,208,57],
    [22115,258,137,225,65],[22116,258,154,214,94],[22117,263,182,199,102],
    [22120,288,234],[22121,287,231,318,313],[22127,253,133,290,89],
    [35377,268,230,281,280],[35380,260,204,212,151],[35382,253,189,200,124],
    [35383,255,204,184,136],[35385,270,236,253,306],[35396,229,141,307,161]
  ]){
    replay.seek(frame)
    assert.ok(cameraPose(camera,r))
    const ground=r.course.height(r.origin.x,r.origin.z)
    const p=shotPose(r,r.swingTime,ground)
    actor.update(r.origin,r.aim,r.club,r.type,r.swingTime,r.power,ground,p,r.course)
    const xy=point=>{
      point.project(camera)
      return [320*(1+point.x),180*(1-point.y)]
    }
    const [x,y]=xy(actor.club.localToWorld(v()))
    assert.ok(Math.hypot(x-gx,y-gy)<5,'grip at '+frame)
    if(frame===22120){
      const [sx,sy]=xy(actor.club.localToWorld(v(0,.709,0)))
      assert.ok(Math.abs(sx-x-11)<5&&Math.abs(sy-310)<7)
    }else{
      const [u,w]=xy(actor.root.localToWorld(p.grip.clone().addScaledVector(p.shaft,p.shaftLength)))
      assert.ok(Math.hypot(u-tx,w-ty)<8,'swing ray at '+frame)
    }
  }
  // There is still a stationary ball at 22121. The first visible
  // tracer appears one frame later and the shadow meets it at 22270.
  for(const [frame,y,tolerance] of [[22121,315,3],[22122,216,15],[22123,164,5]]){
    replay.seek(frame)
    assert.ok(cameraPose(camera,r))
    assert.ok(Math.abs(180*(1-r.ball.position.clone().project(camera).y)-y)<tolerance)
    assert.ok(Math.abs(22121+30*r.predicted.firstBounce-22270)<.55)
  }
})
