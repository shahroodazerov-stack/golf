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
