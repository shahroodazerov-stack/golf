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
