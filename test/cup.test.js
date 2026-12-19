import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { BallFlight, clubs, launch, simulate, CUP, RADIUS, DT, GRAVITY, surfaces } from '../src/game/physics.js'
import { Course } from '../src/game/course.js'
import { Round } from '../src/game/round.js'

// Start just before the rim, specifying the incoming speed in m/s and
// the lateral offset as a fraction of cup radius.
function approach(offset,speed,arrival=.25,grade=0){
  const surface={
    height:(x,z)=>grade*z,
    normal:(x,z,n)=>n.set(0,1,-grade).normalize(),
    surface:()=> 'Green',pin:new Vector3()
  }
  const x=offset*CUP,z=CUP*Math.sqrt(1-offset*offset)+arrival*speed*DT
  const origin=new Vector3(x,surface.height(x,z)+RADIUS,z)
  const shot=launch({club:clubs.at(-1)})
  shot.v.set(0,-grade*speed,-speed)
  return new BallFlight(origin,shot,surface)
}

function crossing(...args){
  const b=approach(...args)
  let low=RADIUS,high=RADIUS
  while(!b.done && b.time<20){
    b.step()
    const p=b.position,h=p.y-b.course.height(p.x,p.z)
    low=Math.min(low,h)
    high=Math.max(high,h)
  }
  assert.ok(b.done)
  assert.ok(Number.isFinite(b.position.length()))
  if(b.phase==='rest')assert.ok(Math.hypot(b.position.x,b.position.z)>=CUP)
  return {b,low,high}
}

test('a caught putt carries its incoming velocity into unsupported free fall',()=>{
  const b=approach(.25,1)
  b.step()
  assert.equal(b.phase,'sink')
  const entry=b.position.clone(),v=b.velocity.clone()
  const n=10,t=n*DT
  for(let i=0;i<n;i++)b.step()
  const expected=entry.addScaledVector(v,t)
  expected.y-=.5*GRAVITY*t*t
  assert.ok(b.position.distanceTo(expected)<1e-9)
  assert.ok(Math.abs(b.velocity.y+GRAVITY*t)<1e-9)
})

test('a dribbler tips over the edge without snapping sideways or cutting through the liner',()=>{
  for(const grade of [-.03,0,.03]){
    const b=approach(.25,.04,.25,grade)
    b.step()
    assert.equal(b.phase,'sink')
    const entry=b.position.clone()
    const distance=Math.hypot(b.origin.x,b.origin.z)
    b.step()
    assert.ok(Math.abs(entry.distanceTo(b.position)/DT-b.events[0].speed)<.001)
    while(!b.done && b.time<1){
      const {x,y,z}=b.position
      const height=y-b.course.height(x,z)
      const gap=CUP-Math.hypot(x,z)
      assert.ok(Math.hypot(gap,Math.max(0,height))>=RADIUS-1e-8)
      assert.equal(b.distance,distance)
      if(b.time<.05)assert.ok(b.velocity.length()<.08)
      b.step()
    }
    assert.equal(b.phase,'holed')
    assert.equal(b.distance,distance)
    assert.ok(b.position.y<-RADIUS)
    assert.equal(b.velocity.length(),0)
    assert.equal(b.spin,0)
    assert.deepEqual(b.events.map(e=>e.type),['cup'])
  }
})

test('a gentle lip-out turns around the cup while a fuller graze can circle in',()=>{
  for(const sign of [-1,1]){
    const miss=crossing(sign*.93,.4).b
    assert.deepEqual(miss.events.map(e=>e.type),['lip','rest'])
    assert.ok(sign*miss.position.x<-.02 && miss.position.z<-.08)
    const catchBall=crossing(sign*.925,.4).b
    assert.deepEqual(catchBall.events.map(e=>e.type),['lip','cup'])
    assert.ok(catchBall.events[1].time-catchBall.events[0].time>.2)
    assert.equal(catchBall.phase,'holed')
  }
})

test('a nearly stopped ball cannot balance forever on the last micron of the edge',()=>{
  const b=approach(.9999,.04)
  while(!b.done && b.time<1)b.step()
  assert.equal(b.phase,'holed')
  assert.ok(b.position.y<-RADIUS)
  assert.equal(crossing(.9999,.05).b.phase,'rest')
})

test('rolling on all eighteen putting surfaces loses energy to grass as it breaks',()=>{
  for(let hole=1;hole<=18;hole++){
    const c=new Course(hole)
    const start=c.pin.clone().setY(c.pin.y+RADIUS)
    const b=new BallFlight(start,launch({club:clubs.at(-1),power:.08}),c,{cup:false})
    // For pure rolling, translation and rotation together give 7mv²/10.
    const energy=()=>.7*b.velocity.lengthSq()+GRAVITY*b.position.y
    b.step()
    const initial=energy(),prev=b.position.clone()
    let work=0
    for(let i=0;i<96;i++){
      const before=energy()
      b.step()
      assert.equal(b.lie,'Green')
      assert.ok(energy()<before,'energy gain on '+hole)
      const drag=(c.greenResistance??surfaces.Green[1])+.013*b.velocity.lengthSq()
      work+=1.4*drag*prev.distanceTo(b.position)
      prev.copy(b.position)
    }
    assert.ok(Math.abs((initial-energy())/work-1)<.01,'energy balance on '+hole)
  }
})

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
