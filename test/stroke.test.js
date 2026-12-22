import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Scene,Texture} from 'three'
import {clubs} from '../src/game/physics.js'
import {Round} from '../src/game/round.js'
import {buildPlayer,Golfer} from '../src/render/golfer.js'
import {LiveStroke} from '../src/render/stroke.js'
import {playedPose,shotPose} from '../src/render/swing.js'

const strokes=[[2,0,'Full'],[1,1,'Full'],[5,3,'Full'],[7,9,'Full'],[7,11,'Full'],[7,12,'Full'],[7,12,'Pitch'],[7,12,'Chip'],[7,12,'Splash'],[7,13,'Putt']]
const set=([hole,index,type])=>{
  const r=new Round(hole,{wind:'calm',ground:'normal',green:'normal',seed:3})
  r.club=clubs[index]
  r.type=type
  r.power=1
  r.predict()
  return {r,hand:new LiveStroke(),ground:r.course.height(r.origin.x,r.origin.z)}
}
const degrees=(a,b)=>a.angleTo(b)*180/Math.PI

test('the club follows the draw and swings down from wherever it is let go',()=>{
  for(const stroke of strokes)for(const share of [1,.5,.2]){
    const {r,hand,ground}=set(stroke),name=`${r.club.name} ${r.type} ${share}`
    const rest=shotPose(r,-1,ground)
    r.begin()
    let last=null,high=0
    const see=()=>{
      const p=hand.pose(r,r.swingTime,ground)
      if(last){
        // A driver turns about eleven degrees a tick at the ball.
        assert.ok(degrees(p.shaft,last.shaft)<14,`${name}: ${degrees(p.shaft,last.shaft)}° at ${r.swingTime}`)
        assert.ok(p.grip.distanceTo(last.grip)<.075,name)
        assert.ok(p.torsoQ.angleTo(last.torsoQ)<.09,name)
      }
      return last=p
    }
    for(let i=0;i<=150;i++){
      r.draw(share*i/150)
      high=Math.max(high,see().grip.y)
      if(!i)assert.ok(degrees(last.shaft,rest.shaft)<2,name)
    }
    if(share===1&&stroke[2]==='Full')assert.ok(high>1.45,`${name}: hands at ${high}`)
    r.swing({tempo:1})
    // Nobody rushes a short stroke: the time to the ball stays the same.
    assert.ok(r.windup>.2&&r.windup<.32,name)
    let top=0
    while(r.state==='swing'){
      top=Math.max(top,see().grip.y)
      r.tick(1/240)
    }
    assert.ok(top<high+.1,`${name}: went on back after the release`)
  }
})

test('the arms are long through the ball and the strike itself is unchanged',()=>{
  const source=new URL('../public/assets/',import.meta.url)
  const rig=JSON.parse(readFileSync(new URL('player.json',source))),bin=readFileSync(new URL('player.bin',source))
  const asset=buildPlayer(rig,bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),new Texture())
  const actor=new Golfer(new Scene(),asset)
  for(const stroke of [[2,0,'Full'],[5,3,'Full'],[12,6,'Full'],[7,9,'Full']]){
    const {r,ground}=set(stroke)
    const lead=(pose,t)=>{
      actor.update(r.origin,r.aim,r.club,r.type,t,r.power,ground,pose(r,t,ground),r.course)
      const {upperL,lowerL,handL}=actor.bones
      return degrees(upperL.position.clone().sub(lowerL.position),handL.position.clone().sub(lowerL.position))
    }
    assert.ok(lead(playedPose,0)>130,`${r.club.name}: ${lead(playedPose,0)}° at impact`)
    assert.ok(lead(playedPose,.05)>lead(shotPose,.05)+20,r.club.name)
    const struck=playedPose(r,0,ground),measured=shotPose(r,0,ground)
    assert.ok(struck.grip.distanceTo(measured.grip)<.002)
    assert.ok(struck.shaft.distanceTo(measured.shaft)<1e-9)
  }
})

test('both sides of the swing shrink with the shot, and a full swing stays whole',()=>{
  for(const stroke of [[2,0,'Full'],[5,5,'Full'],[7,12,'Full'],[7,12,'Pitch'],[7,12,'Splash']]){
    const {r:whole,ground}=set(stroke),full=playedPose(whole,.9,ground)
    let before=null
    for(const power of [.3,.5,.7,.85,1]){
      const {r,hand}=set(stroke),name=`${r.club.name} ${r.type} ${power}`
      r.power=power
      r.predict()
      r.begin()
      let top=0,finish=0,last=null
      const see=t=>{
        const p=hand.pose(r,t,ground)
        if(last){
          assert.ok(p.grip.distanceTo(last.grip)<.075,`${name}: hands jump at ${t}`)
          assert.ok(p.torsoQ.angleTo(last.torsoQ)<.09,`${name}: body jumps at ${t}`)
        }
        return last=p
      }
      for(let i=0;i<=100;i++){
        r.draw(i/100)
        top=Math.max(top,see(r.swingTime).grip.y)
      }
      r.swing({tempo:1})
      while(r.state==='swing'){see(r.swingTime);r.tick(1/240)}
      // The ball leaves from the measured strike, whatever the length.
      const struck=hand.pose(r,0,ground),plain=playedPose(r,0,ground)
      assert.ok(struck.grip.distanceTo(plain.grip)<1e-9&&struck.shaft.distanceTo(plain.shaft)<1e-9,name)
      for(let t=0;t<1;t+=1/240)finish=Math.max(finish,see(t).grip.y)
      if(before){
        assert.ok(top>before.top-.005,`${name}: ${top} m at the top after ${before.top}`)
        assert.ok(finish>before.finish+.03,`${name}: ${finish} m at the finish after ${before.finish}`)
      }
      before={top,finish}
      // Half a full shot ends with the hands well under the shoulders.
      if(r.type==='Full'&&power===.5)assert.ok(top<1.3&&finish<1.36,`${name}: ${top} and ${finish}`)
      if(power===1)assert.ok(hand.pose(r,.9,ground).grip.distanceTo(full.grip)<1e-9,name)
    }
  }
})
