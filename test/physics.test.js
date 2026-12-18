import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { clubs, launch, simulate, YARD, RADIUS } from '../src/game/physics.js'
import { Course, scorecard } from '../src/game/course.js'

const flat = {
  height:()=>0,normal:(x,z,n)=>n.set(0,1,0),
  surface:()=> 'Fairway', pin:new Vector3(0,0,-500)
}
const origin=new Vector3(0,RADIUS,0)
const play = (params,course=flat)=>simulate(origin,launch({club:clubs[1],...params}),course)
test('all eighteen tees and pins are on playable surfaces',()=>{
  assert.equal(scorecard.reduce((s,h)=>s+h.par,0),72)
  for (const {number,yards} of scorecard) {
    const c=new Course(number)
    assert.equal(c.surface(0,0),'Tee Box')
    assert.equal(c.surface(c.pin.x,c.pin.z),'Green')
    assert.ok(Math.abs(Math.hypot(c.pin.x,c.pin.z)/YARD-yards)<1e-6)
    assert.ok(c.normal(c.pin.x,c.pin.z).y>.998)
  }
})
test('flat fairway distances agree with bag and simulation is deterministic',()=>{
  for(const club of clubs.slice(0,-1)){
    const s=play({club})
    assert.ok(Math.abs(s.distance/YARD-club.yards)<.45,club.name)
    assert.deepEqual(s.position,play({club}).position)
    assert.equal(s.phase,'rest')
    assert.ok(s.apex>20 && s.bounces>0)
  }
})
test('opening 97% wood carries and releases to the recorded fairway',()=>{
  const c=new Course(1)
  const b=simulate(c.tee,launch({club:clubs[1],power:.97,aim:.035,wind:c.wind}),c)
  assert.equal(b.lie,'Fairway')
  assert.ok(Math.abs(b.distance/YARD-253)<1)
  assert.ok(Math.abs(b.position.distanceTo(c.pin)/YARD-114)<1)
})
test('wind and spin curve shots in opposite directions',()=>{
  assert.ok(play({shape:15}).position.x>10)
  assert.ok(play({wind:new Vector3(-5,0,0)}).position.x< -3)
  assert.ok(play({power:.75}).distance<play({}).distance)
})
test('putts hole out at appropriate speed and miss when overhit or off line',()=>{
  const green={...flat,surface:()=> 'Green',pin:new Vector3(0,0,-3)}
  const putt={club:clubs.at(-1),power:3.18/(44*YARD)}
  assert.equal(play(putt,green).phase,'holed')
  assert.equal(play({...putt,aim:.1},green).phase,'rest')
  assert.equal(play({...putt,power:.35},green).phase,'rest')
})
test('a water impact ends a shot and produces a splash',()=>{
  const b=play({},{...flat,surface:()=> 'Water'})
  assert.equal(b.phase,'penalty')
  assert.equal(b.events.at(-1).type,'splash')
})

test('first tee stays level between the markers and drops to the curved cart path',()=>{
  const c=new Course(1)
  for(const x of [-1.78,-.96,0,1.78]){
    assert.equal(c.height(x,0),0)
    assert.equal(c.surface(x,0),'Tee Box')
  }
  assert.equal(c.surface(3.12,-4.72),'Light Rough')
  assert.ok(c.height(4.43,-4.67)<-.33)
  for(const d of [3,7,14,23,29,48]){
    const x=c.path(d),radius=c.pathRadius(d)
    for(const side of [-1,1]){
      assert.equal(c.surface(x+side*(radius-.01),-d),'Path')
      assert.notEqual(c.surface(x+side*(radius+.01),-d),'Path')
    }
  }
})
