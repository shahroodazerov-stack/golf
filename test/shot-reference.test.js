import {Round} from '../src/game/round.js'
import {simulate} from '../src/game/physics.js'
import assert from 'node:assert/strict'
import test from 'node:test'

test('the 17th can be aced with the filmed 98% 9 iron and a calibrated heading',()=>{
  const r=new Round(17)
  assert.equal(r.club.name,'9 Iron')
  r.aim=-.0003
  r.power=.98
  r.predict()
  assert.equal(r.predicted.phase,'holed')
  assert.ok(r.predicted.events.some(e=>e.type==='bounce'))
  assert.equal(simulate(r.origin,r.shot(.98,1),r.course).phase,'rest')
})

test('an entire round can be played via the same input loop',()=>{
  const r=new Round()
  for(let i=0;i<140&&r.state!=='complete';i++){
    r.begin()
    r.tick(.1)
    r.release()
    r.tick(1)
    r.advance()
    r.tick(6)
    assert.equal(r.state,'result')
    r.advance()
  }
  assert.equal(r.state,'complete')
  assert.equal(r.scores.length,18)
  assert.equal(r.history.filter(e=>e.outcome==='holed').length,18)
})
