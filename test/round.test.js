import { Round } from '../src/game/round.js'
import { RADIUS } from '../src/game/physics.js'
import assert from 'node:assert/strict'
import test from 'node:test'

function play(round) {
  round.begin()
  round.tick(.1)
  round.release()
  round.tick(.9)
  assert.equal(round.state,'flight')
  round.advance()
  for(let i=0;i<600 && round.state==='flight';i++)round.tick(1/60)
  assert.equal(round.state,'result')
}
test('a tap plays the selected shot, followed by the approach from rest',()=>{
  const r=new Round()
  const p=r.predicted.position.clone()
  play(r)
  assert.equal(r.strokes,1)
  assert.ok(p.distanceTo(r.current)<.0001)
  r.advance()
  assert.equal(r.state,'aim')
  assert.equal(r.lie,'Fairway')
  assert.ok(r.origin.distanceTo(p)<.0001)
})
test('a short straight putt advances the hole, then round can restart',()=>{
  for(let i of [1,18]){
    const r=new Round(i)
    r.origin=r.course.pin.clone()
    r.origin.z+=.6
    r.origin.y=r.course.height(r.origin.x,r.origin.z)+RADIUS
    r.strokes=r.course.par-1
    r.prepare()
    assert.equal(r.type,'Putt')
    play(r)
    assert.equal(r.ball.phase,'holed')
    assert.equal(r.scores[i-1],r.course.par)
    r.advance()
    if(i===18){
      assert.equal(r.state,'complete')
      r.advance()
      assert.equal(r.hole,1)
    }else assert.equal(r.hole,2)
  }
})
test('all first shots generate bounded trajectory data',()=>{
  for(let hole=1;hole<=18;hole++){
    const r=new Round(hole)
    assert.ok(r.line.length>30 && r.line.length<820)
    assert.ok(r.line.every(p=>Number.isFinite(p.length())))
  }
})

test('the eighth tee suggestion stays on the near side of the ravine after a penalty',()=>{
  const r=new Round(8)
  for(let i=0;i<2;i++){
    assert.equal(r.club.name,'3 Wood')
    assert.equal(r.predicted.lie,'Fairway')
    assert.ok(Math.abs(r.predicted.distance/.9144-246)<1)
    if(i===0){
      r.fire(1)
      r.tick(48)
      assert.equal(r.ball.phase,'penalty')
      r.advance()
    }
  }
})

test('a charged release updates the landing cue and every 20 Hz forecast sample',()=>{
  const r=new Round()
  const original=r.predicted
  r.begin()
  r.tick(.57)
  r.release(3,-2)
  assert.notEqual(r.predicted,original)
  assert.notEqual(r.predicted.firstBounce,original.firstBounce)
  assert.ok(r.targetPoint.equals(r.predicted.events.find(e=>e.type==='bounce').position))
  r.tick(r.windup)
  assert.ok(r.current.equals(r.line[0]))
  for(const sample of r.line.slice(1)){
    r.tick(1/20)
    assert.ok(sample.equals(r.current))
  }
  assert.equal(r.state,'result')
  assert.equal(r.ball.firstBounce,r.predicted.firstBounce)
  assert.equal(r.ball.phase,r.predicted.phase)
})

test('an unchanged tap reuses its forecast and a face-only miss gets a new one',()=>{
  for(const face of [0,-3]){
    const r=new Round()
    const line=r.line
    r.begin()
    r.tick(.08)
    r.release(face)
    assert.equal(r.line===line,face===0)
    r.tick(30)
    assert.ok(r.current.equals(r.predicted.position))
  }
})

test('the displayed release power matches taps, held shots and overswings',()=>{
  for(const [seconds,factor] of [[.199,1],[.2,.2/.86],[.43,.5],[.86,1],[.86+Math.PI/10,1.073]]){
    const r=new Round()
    r.begin()
    r.tick(seconds)
    const expected=r.releasePower
    assert.ok(Math.abs(r.releaseFactor-factor)<1e-12)
    assert.ok(Math.abs(expected-r.power*factor)<1e-12)
    r.release()
    assert.equal(r.power,expected)
  }
})

test('release timestamps can correct a missed frame without advancing the swing',()=>{
  for(const [tick,event,factor] of [[.34,.12,1],[.1,.43,.5]]){
    const r=new Round()
    r.updateCharge(.5)
    assert.equal(r.elapsed,0)
    const target=r.power*factor
    r.begin()
    r.tick(tick)
    r.updateCharge(event)
    assert.equal(r.time,tick)
    assert.equal(r.elapsed,event)
    assert.equal(r.charge,event/.86)
    assert.equal(r.releasePower,target)
    r.release()
    r.updateCharge(1)
    assert.equal(r.elapsed,0)
    assert.equal(r.power,target)
  }
})
