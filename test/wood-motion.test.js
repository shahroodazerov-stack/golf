import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { clubs, RADIUS } from '../src/game/physics.js'
import { CONTACT } from '../src/game/round.js'
import { swingPose, woodAddress } from '../src/render/swing.js'

const wood=clubs[1]
const tee=RADIUS+.033
const scale=new Vector3(1,.906,1)
const stroke=(t,power,height)=>swingPose(t/30,wood,'Full',power,height)
const tip=p=>p.grip.clone().addScaledVector(p.shaft,p.shaftLength).multiply(scale)

test('the glance up the first fairway keeps both hands at address',()=>{
  const address=woodAddress(292,wood,.97,tee)
  const check=woodAddress(311,wood,.97,tee)
  assert.ok(check.headQ.angleTo(address.headQ)>.45)
  assert.ok(check.gazeYaw>0)
  for(const f of [178,301,311,324,451,472]){
    const p=woodAddress(f,wood,.97,tee)
    assert.ok(p.grip.distanceTo(address.grip)<1e-10)
    assert.ok(p.shaft.distanceTo(address.shaft)<1e-10)
    if(f!==311)assert.ok(p.headQ.angleTo(address.headQ)<1e-6)
  }
})

test('the three-wood keeps its length and face orientation through both lies',()=>{
  const up=new Vector3(0,1,0)
  for(const height of [RADIUS,tee])for(const power of [.05,.58,.97,1.075]){
    const start=stroke(473-CONTACT,power,height)
    assert.ok(start.grip.distanceTo(stroke(-30,power,height).grip)<1e-10)
    const length=tip(start).distanceTo(start.grip.clone().multiply(scale))
    let previous=start.clubQ
    for(let t=-25;t<180;t+=.125){
      const p=stroke(t,power,height)
      assert.ok(up.clone().applyQuaternion(p.clubQ).distanceTo(p.shaft)<1e-9)
      const d=tip(p).distanceTo(p.grip.clone().multiply(scale))
      assert.ok(Math.abs(length-d)<1e-9)
      assert.ok(previous.angleTo(p.clubQ)<.25,'club rotation at '+t)
      previous=p.clubQ
    }
  }
})

test('the three-wood passes the ball at its low point with a square face',()=>{
  for(const h of [RADIUS,tee]){
    let speed=0
    for(const power of [.05,.58,.97,1.075]){
      const p=stroke(0,power,h)
      assert.ok(tip(p).distanceTo(new Vector3(0,h,p.reach))<1e-9)
      const line=new Vector3(1,0,0)
      const face=line.clone().applyQuaternion(p.clubQ)
      assert.ok(face.distanceTo(line.projectOnPlane(p.shaft).normalize())<1e-9)
      const a=tip(stroke(-.01,power,h)),b=tip(stroke(.01,power,h))
      assert.ok(a.y>h&&b.y>h)
      const velocity=b.sub(a).multiplyScalar(30/.02)
      assert.ok(velocity.x>speed&&Math.abs(velocity.y)<.02)
      speed=velocity.x
    }
    assert.ok(speed>45&&speed<53)
  }
})
