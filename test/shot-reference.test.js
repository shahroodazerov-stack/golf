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

test('first drive tracks filmed yardages from launch through rollout',()=>{
  const r=new Round()
  r.fire()
  let previous=473
  for(const [frame,yards] of [
    [499,2],[501,7],[507,21],[510,27],[520,48],[530,66],[540,83],[555,105],
    [570,125],[585,142],[600,158],[615,172],[630,185],[645,197],[659,207],
    [679,220],[699,233],[705,237],[719,240],[739,243],[759,246],[779,249],
    [799,251],[819,252],[839,252],[859,253]
  ]){
    r.tick((frame-previous)/30)
    previous=frame
    assert.ok(Math.abs(r.ball.distance/.9144-yards)<2,'frame '+frame)
  }
  assert.ok(Math.abs(r.ball.firstBounce*30+498.125-704)<1)
  assert.equal(r.state,'result')
  assert.equal(Math.round(r.ball.distance/.9144),253)
})

test('first green checks the high wedge, then accepts a chip and a downhill putt',()=>{
  const r=new Round()
  const towardPin=()=>Math.atan2(r.course.pin.x-r.origin.x,r.origin.z-r.course.pin.z)
  function play(contact,first,readings,scale=.9144){
    r.fire()
    let prior=contact-r.windup*30
    for(const [index,reading] of readings.entries()){
      const frame=first+index*15
      r.tick((frame-prior)/30)
      prior=frame
      assert.ok(Math.abs(r.ball.distance/scale-reading)<.7,'distance at '+frame)
    }
    if(!r.ball.done)r.tick(8)
    assert.equal(r.state,'result')
  }
  r.fire()
  r.tick(15)
  r.advance()
  r.loft=9.82
  play(1319.25,1335,[16,28,38,46,53,59,65,71,77,82,88,94,101,101,101,101,100,100,99,99,98,98])
  assert.ok(r.ball.carry-r.ball.distance>2.5)
  r.advance()
  assert.equal(r.lie,'Fairway')
  assert.equal(r.type,'Chip')
  assert.equal(Math.round(r.target),16)
  // This manual wedge was aimed straight at the pin. From its lie the
  // chip needs one more percent than the recorded shot on the left.
  r.power=.98
  r.aim=towardPin()-.0422
  play(1857.25,1875,[6,11,13,15,16,17,18,19,19,20,20,20,20])
  r.advance()
  assert.equal(r.lie,'Green')
  assert.equal(Math.round(r.target),12)
  r.aim=towardPin()+.068
  r.power=.11
  play(2408,2415,[2,5,7,10,12],.3048)
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.resultName,'Par')
  assert.equal(r.score,0)
})
