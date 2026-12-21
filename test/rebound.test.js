import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { BallFlight, clubs, launch, RADIUS } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'

function impact(lie,down,along,grade=0,spin=275){
  const angle=Math.atan(grade)
  const n=new Vector3(0,Math.cos(angle),Math.sin(angle))
  const tangent=new Vector3(0,Math.sin(angle),-Math.cos(angle))
  const bank={
    surface:()=>lie,
    height:(x,z)=>-grade*z,
    normal:(x,z,out)=>out.copy(n),
    pin:new Vector3(0,0,-400)
  }
  const shot=launch({club:clubs[5]})
  shot.spin=spin
  shot.v.copy(tangent).multiplyScalar(along).addScaledVector(n,-down)
  const ball=new BallFlight(new Vector3(0,RADIUS,0),shot,bank)
  ball.bounce()
  return {ball,up:ball.velocity.dot(n),forward:ball.velocity.dot(tangent)}
}

test('the 6 iron plugs in the twelfth bunker without springing vertically out of the sand',()=>{
  const r=new Round(),replay=new Replay(r)
  replay.seek(25570)
  assert.equal(r.ball.phase,'flight')
  replay.seek(25572)
  const b=r.ball
  assert.equal(b.lie,'Bunker')
  assert.ok(Math.abs(shots[41].contact+30*b.firstBounce-25571)<.5)
  assert.equal(b.bounces,1)
  assert.equal(b.phase,'rest')
  assert.ok(b.position.distanceTo(b.landing)<.001)
  assert.equal(b.spin,0)
  assert.equal(replay.checkpoints[41].predicted.events.filter(e=>e.type==='bounce').length,1)
  replay.seek(25790)
  assert.equal(r.ball.bounces,1)
  assert.equal(r.ball.lie,'Bunker')
  assert.equal(r.ball.phase,'rest')
  replay.seek(26100)
  assert.equal(r.ball.phase,'holed')
})

test('loose sand absorbs a steep strike but allows a fast shallow skip on either bank',()=>{
  for(const grade of [-.35,0,.35]){
    const steep=impact('Bunker',20,15,grade)
    assert.equal(steep.ball.phase,'roll')
    assert.ok(Math.abs(steep.up)<1e-10)
    assert.ok(steep.forward>=0&&steep.forward<.05)
    assert.equal(steep.ball.spin,0)
    const skip=impact('Bunker',6,33,grade)
    const turf=impact('Fairway',6,33,grade)
    assert.equal(skip.ball.phase,'flight')
    assert.ok(skip.up>.14&&skip.up<.5*turf.up)
    assert.ok(skip.forward>0&&skip.forward<turf.forward)
    const drop=impact('Bunker',3,0,grade,1200)
    assert.ok(drop.ball.velocity.length()<1e-10)
    assert.equal(drop.ball.spin,0)
  }
})
