import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { clubs, FOOT, RADIUS, simulate, YARD } from '../src/game/physics.js'
import { Replay } from '../src/game/replay.js'
import { Round } from '../src/game/round.js'

// A green off the fairway centre line. Keep the first yard in the
// selected lie so a soft shot can fail to escape.
function setup(yards,lie,grade=0){
  const r=new Round()
  const d=yards*YARD
  r.course={
    number:3,par:4,length:d,center:()=>12,wind:new Vector3(),
    pin:new Vector3(0,-d*grade,-d),height:(x,z)=>grade*z,
    normal:(x,z,n)=>n.set(0,1,-grade).normalize(),
    surface:(x,z)=>z>-YARD?lie:'Green'
  }
  r.origin.set(0,RADIUS,0)
  r.strokes=2
  r.prepare()
  return r
}

const free=r=>simulate(r.origin,r.shot(),r.course,{cup:false})

test('chip aim and power follow the pin through the limit of the rated carry',()=>{
  for(const yards of [14.5,14.6,15,15.1,16.25,20]){
    const r=setup(yards,'Fairway')
    assert.equal(r.type,'Chip')
    assert.equal(r.aim,0)
    assert.ok(r.power<1)
    assert.ok(Math.abs(free(r).distance-r.distance)<.05)
  }
})

test('a long bunker escape gets a reachable alternative and keeps manual selections',()=>{
  const r=setup(34,'Bunker')
  assert.equal(r.type,'Pitch')
  assert.ok(Math.abs(free(r).distance-r.distance)<.08)
  r.changeType()
  assert.equal(r.type,'Chip')
  r.changeType()
  assert.equal(r.type,'Splash')
  assert.equal(r.power,1)
  assert.ok(Math.abs(r.plannedDistance/YARD-20.1)<.15)
  assert.ok(r.predicted.distance<r.distance-9*YARD)
  for(const lie of ['Rough','Bunker']){
    const long=setup(60,lie)
    assert.equal(long.type,'Full')
    assert.ok(Math.abs(free(long).distance-long.distance)<.08)
  }
})

test('the live marker measures actual first contact across the bag, lies and wind',()=>{
  for(const lie of ['Fairway','Rough','Bunker']){
    const r=setup(90,lie)
    r.course.wind.set(1.5,0,3)
    for(const club of clubs.slice(0,-1)){
      r.club=club
      r.type='Full'
      for(const power of [.42,1]){
        r.power=power
        r.predict()
        assert.equal(r.plannedDistance,r.predicted.carry)
        assert.ok(r.targetPoint.equals(r.predicted.landing))
      }
    }
  }
  const r=setup(12,'Bunker')
  r.power=.3
  r.predict()
  assert.equal(r.predicted.bounces,1)
  assert.ok(!r.predicted.events.some(e=>e.type==='bounce'))
  assert.equal(r.plannedDistance,r.predicted.carry)
  assert.ok(r.plannedDistance<r.predicted.distance)
  r.course.surface=()=> 'Water'
  r.predict()
  assert.equal(r.predicted.phase,'penalty')
  assert.equal(r.plannedDistance,r.predicted.distance)
})

test('the putt marker shows slope-adjusted free rollout through both catches and misses',()=>{
  for(const grade of [-.03,.03]){
    const r=setup(8,'Green',grade)
    assert.equal(r.predicted.phase,'holed')
    assert.ok(Math.abs(r.plannedDistance-r.distance-.18)<.01)
    assert.ok(Math.abs(r.plannedDistance-r.range*r.power)>.8)
    const pace=r.plannedDistance
    r.adjust(0,0,18,12)
    assert.equal(r.plannedDistance,pace)
    r.changeClub(-1)
    r.adjust(0,0,0,12)
    r.changeClub(1)
    assert.equal(r.plannedDistance,pace)
    r.adjust(.02)
    assert.equal(r.predicted.phase,'rest')
    assert.ok(Math.abs(r.plannedDistance-pace)<.01)
    const p=r.targetPoint
    assert.equal(p.y,r.course.height(p.x,p.z)+RADIUS)
    assert.equal(r.plannedDistance,r.predicted.distance)
  }
})

test('a graze without an audible lip strike leaves the same pace on the marker',()=>{
  const r=setup(2/3,'Green',.02)
  r.course.height=(x,z)=>.018*x+.02*z
  r.course.normal=(x,z,n)=>n.set(-.018,1,-.02).normalize()
  r.prepare()
  assert.ok(r.predicted.crossedCup)
  assert.deepEqual(r.predicted.events.map(e=>e.type),['rest'])
  assert.equal(r.plannedDistance,free(r).distance)
})

test('a small pace change on the seventh keeps the four-foot putt on its shelf',()=>{
  const replay=new Replay(new Round())
  const r=new Round(7)
  r.origin=replay.checkpoints[24].origin.clone()
  r.strokes=2
  r.prepare()
  assert.ok(Math.abs(r.target-4)<.02)
  assert.equal(r.predicted.lie,'Green')
  assert.ok(Math.abs(r.plannedDistance/FOOT-4.5)<.1)
  r.adjust(0,.00013)
  assert.equal(r.predicted.lie,'Bunker')
  assert.ok(r.plannedDistance>10*FOOT)
})

test('a buried fairway shot gets an iron over the lip without overriding a manual wood',()=>{
  for(const [power,loft] of [[.92,0],[.98,-4]]){
    const r=new Round(3)
    r.loft+=loft
    r.fire(power)
    r.tick(20)
    r.advance()
    assert.equal(r.lie,'Bunker')
    assert.equal(r.type,'Full')
    assert.ok(r.club.index>=2&&r.club.index<=8)
    assert.ok(r.predicted.carry>125)
    assert.equal(r.predicted.lie,'Green')
    assert.ok(r.predicted.position.distanceTo(r.course.pin)<7)
    const aim=r.aim
    r.changeClub(1-r.club.index)
    assert.equal(r.aim,aim)
    assert.equal(r.club.name,'3 Wood')
    assert.ok(r.plannedDistance<2)
    assert.ok(r.predicted.distance<60)
  }
})

test('the second bank favours a clean carry over a glancing strike with similar rollout',()=>{
  const r=new Round(2)
  const x=11.37891,d=250.93
  r.origin.set(x,r.course.height(x,-d)+RADIUS,-d)
  r.strokes=1
  r.prepare()
  assert.equal(r.lie,'Bunker')
  assert.ok(r.predicted.carry>145)
  const clean=r.predicted.position.distanceTo(r.course.pin)
  r.changeClub(-r.club.index)
  assert.equal(r.club.index,0)
  assert.ok(r.predicted.carry<.1)
  assert.ok(Math.abs(clean-r.predicted.position.distanceTo(r.course.pin))<YARD)
})
