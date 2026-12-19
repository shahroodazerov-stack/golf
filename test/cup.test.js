import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { BallFlight, clubs, launch, simulate, CUP, RADIUS, DT } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'

// Start just before the rim, specifying the incoming speed in m/s and
// the lateral offset as a fraction of cup radius.
function crossing(offset,speed,arrival=.25,grade=0){
  const surface={
    height:(x,z)=>grade*z,
    normal:(x,z,n)=>n.set(0,1,-grade).normalize(),
    surface:()=> 'Green',pin:new Vector3()
  }
  const x=offset*CUP,z=CUP*Math.sqrt(1-offset*offset)+arrival*speed*DT
  const origin=new Vector3(x,surface.height(x,z)+RADIUS,z)
  const shot=launch({club:clubs.at(-1)})
  shot.v.set(0,-grade*speed,-speed)
  const b=new BallFlight(origin,shot,surface)
  let low=RADIUS,high=RADIUS
  while(!b.done && b.time<20){
    b.step()
    const p=b.position,h=p.y-surface.height(p.x,p.z)
    low=Math.min(low,h)
    high=Math.max(high,h)
  }
  assert.ok(b.done)
  assert.ok(Number.isFinite(b.position.length()))
  if(b.phase==='rest')assert.ok(Math.hypot(b.position.x,b.position.z)>=CUP)
  return {b,low,high}
}

test('a deep catch drops, a thinner one bends inward symmetrically, a graze runs on',()=>{
  assert.equal(crossing(.7,1).b.phase,'holed')
  const a=crossing(.82,1),b=crossing(-.82,1)
  assert.deepEqual(a.b.events.map(e=>e.type),['lip','rest'])
  assert.ok(a.low<RADIUS-.001)
  assert.ok(a.b.position.z<-.5 && a.b.position.x<-.05)
  assert.ok(Math.abs(a.b.position.x+b.b.position.x)<1e-9)
  assert.ok(Math.abs(a.b.position.z-b.b.position.z)<1e-9)
  const graze=crossing(.999,1).b
  assert.ok(Math.abs(graze.position.x-.999*CUP)<.0001)
  assert.ok(graze.position.z<-.9)
})

test('a grazing segment shorter than one tick still brushes the lip',()=>{
  const q=.9999
  const center=crossing(q,1,.3).b
  assert.ok(center.origin.z>0 && center.origin.z<DT)
  assert.ok(Math.hypot(center.origin.x,center.origin.z-DT)>CUP)
  assert.ok(center.position.x<q*CUP && center.position.x>q*CUP-.0001)
  assert.equal(crossing(1,1).b.position.x,CUP)
})

test('an overhit center putt dips, strikes the far lip and skips with its spin intact',()=>{
  for(const slope of [-.03,0,.03]){
    const {b,low,high}=crossing(0,2,.25,slope)
    assert.deepEqual(b.events.map(e=>e.type),['lip','bounce','rest'])
    assert.ok(b.events[0].position.z<0)
    assert.ok(low<RADIUS-.005 && high>RADIUS+.01)
    assert.ok(b.position.z< -CUP && b.position.z> -2)
    assert.equal(b.position.x,0)
    assert.equal(b.carry,0)
    assert.equal(b.velocity.length(),0)
  }
})

test('fast contact is stable as the rim crossing shifts within a solver tick',()=>{
  const samples=[.05,.24,.46,.73,.95].map(t=>crossing(.3,6,t))
  for(const {b,high} of samples){
    assert.equal(b.phase,'rest')
    assert.ok(b.events.some(e=>e.type==='lip'))
    assert.ok(Math.abs(high-samples[0].high)<.001)
    assert.ok(b.position.distanceTo(samples[0].b.position)<.05)
  }
})

function setupPutt(distance,grade=0){
  const r=new Round()
  r.course={
    number:1,par:4,length:distance,wind:new Vector3(),
    height:(x,z)=>grade*z,
    normal:(x,z,n)=>n.set(0,1,-grade).normalize(),
    surface:()=> 'Green',pin:new Vector3(0,-grade*distance,-distance)
  }
  r.strokes=3
  r.origin=new Vector3(0,RADIUS,0)
  r.prepare()
  return r
}

test('recommended pace carries an aligned putt into the cup with 18 cm to spare',()=>{
  for(const grade of [-.03,0,.03]){
    for(const distance of [.15,3,8]){
      const r=setupPutt(distance,grade)
      assert.equal(r.predicted.phase,'holed')
      const uninterrupted=simulate(r.origin,r.shot(),r.course,{cup:false})
      assert.equal(uninterrupted.phase,'rest')
      assert.ok(Math.abs(uninterrupted.distance-distance-.18)<.01)
    }
  }
})

test('the same pace applies either side of the edge and every tap matches its preview',()=>{
  for(const [q,phase] of [[0,'holed'],[.9,'holed'],[.99,'rest'],[1.01,'rest']]){
    const r=setupPutt(3)
    const aligned=r.power
    r.aim=Math.asin(q*CUP/r.distance)
    r.suggest()
    assert.equal(r.power,aligned)
    const preview=r.predicted
    assert.equal(preview.phase,phase)
    r.begin()
    r.tick(.1)
    r.release()
    r.tick(10)
    assert.equal(r.ball.phase,preview.phase)
    assert.deepEqual(r.ball.position,preview.position)
    assert.equal(r.ball.time,preview.time)
    assert.deepEqual(r.events.filter(e=>['cup','lip','rest'].includes(e.type)),preview.events)
  }
})

test('pace accounts for fringe resistance and caps a putt that cannot reach the target',()=>{
  const r=setupPutt(2)
  const greenPower=r.power
  r.course.surface=(x,z)=>z>-.35?'Fringe':'Green'
  r.prepare()
  assert.ok(r.power>greenPower)
  assert.equal(r.predicted.phase,'holed')
  const pace=simulate(r.origin,r.shot(),r.course,{cup:false})
  assert.ok(Math.abs(pace.distance-2.18)<.01)

  r.course.pin.z=-15
  r.course.surface=()=> 'Rough'
  r.suggest()
  assert.equal(r.power,1)
  assert.ok(r.predicted.distance<r.distance)
})
