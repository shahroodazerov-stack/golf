import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { clubs } from '../src/game/physics.js'

test('expressions follow the missed pitch and ace on fractional frames and rewind',async()=>{
  const {pitchReaction,aceSalute}=await import('../src/render/turn.js')
  const r={origin:new Vector3(),course:{height:()=>0},club:clubs[11],type:'Chip',power:.94}
  assert.equal(pitchReaction(r,9).blink,0)
  assert.equal(pitchReaction(r,12).blink,1)
  assert.equal(pitchReaction(r,36).blink,0)
  assert.ok(pitchReaction(r,96).jawOpen>.2)
  assert.equal(pitchReaction(r,168).jawOpen,0)
  const first=aceSalute(r,37704)
  assert.equal(first.jawOpen,1)
  assert.equal(aceSalute(r,37714).blink,1)
  assert.equal(aceSalute(r,37716).blink,.5)
  assert.equal(aceSalute(r,37742).jawOpen,0)
  assert.ok(aceSalute(r,37790).smile>.5)
  assert.equal(aceSalute(r,37704).jawOpen,first.jawOpen)
  for(let f=37694;f<37922;f+=.25){
    const p=aceSalute(r,f)
    for(const w of [p.blink,p.jawOpen,p.smile])assert.ok(w>=0&&w<=1)
  }
})

test('the left palm holds the wedge below the blade while the other hand opens',async()=>{
  const {pitchReaction}=await import('../src/render/turn.js')
  const r={origin:new Vector3(),course:{height:()=>0},club:clubs[12],type:'Pitch',power:.99}
  let previous
  for(let f=70;f<=124;f+=.25){
    const pose=pitchReaction(r,f),p=new Vector3()
    pose.palm(1,p)
    assert.ok(p.distanceTo(pose.grip.clone().addScaledVector(pose.shaft,.591))<1e-8)
    assert.ok(pose.leftGripRoll>=-2.05&&pose.leftGripRoll<=0)
    if(previous)assert.ok(p.distanceTo(previous)<.012)
    if(f===94){
      assert.ok(pose.relaxAmount>.92)
      assert.ok(pose.leftGripRoll< -2)
    }
    previous=p
  }
})
