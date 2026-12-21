import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Course } from '../src/game/course.js'
import { Round } from '../src/game/round.js'
import { BallFlight, clubs, launch, simulate, GRAVITY, RADIUS, YARD } from '../src/game/physics.js'

const start=new Vector3(0,RADIUS,0)
const turf=new Course(1).fairwayContact
function bank(lie,grade=0,fairwayContact=turf){
  const up=new Vector3(0,1,grade).normalize()
  return {
    height:(x,z)=>-grade*z,normal:(x,z,out)=>out.copy(up),
    surface:()=>lie,pin:new Vector3(0,0,-500),fairwayContact
  }
}

function graze(lie,down,spin,grade=0){
  const shot=launch({club:clubs[1]})
  shot.spin=spin
  const c=bank(lie,grade)
  shot.v.set(0,grade,-1).setLength(18).addScaledVector(c.normal(0,0,new Vector3()),-down)
  const b=new BallFlight(start,shot,c)
  b.bounce()
  return b
}

test('a grazing strike bleeds off slip and loses more speed in longer grass',()=>{
  for(const grade of [-.13,0,.13]){
    let previous=0
    for(const lie of ['Rough','Light Rough','Fairway']){
      const b=graze(lie,1,90,grade)
      assert.ok(b.rim)
      const energy=()=>.5*(b.velocity.lengthSq()+.4*(b.spin*RADIUS)**2)+GRAVITY*(b.position.y-RADIUS)
      let last=energy()
      while(!b.done){
        b.step()
        assert.ok(energy()<=last+.0001,lie+' gained energy')
        last=energy()
      }
      assert.equal(b.phase,'rest')
      assert.equal(b.rim,null)
      assert.equal(b.spin,0)
      assert.ok(b.distance>previous,lie+' on grade '+grade)
      previous=b.distance
    }
  }
})

test('the first tiny skip does not add a tick of sliding distance at 18 m/s',()=>{
  for(const [lie,centre] of [['Rough',3538],['Light Rough',2273],['Fairway',854]]){
    let last,skipped=false,rolled=false
    for(let i=centre-25;i<=centre+25;i++){
      const b=graze(lie,i/1000,300)
      if(b.phase==='flight')skipped=true
      if(b.phase==='roll')rolled=true
      while(!b.done)b.step()
      if(last!==undefined)assert.ok(Math.abs(last-b.distance)<.02,lie+' at '+i+' mm/s')
      last=b.distance
    }
    assert.ok(skipped&&rolled)
  }
})

test('a short tee shot can slide from long grass onto the first fairway',()=>{
  const r=new Round()
  for(const [loft,lo,hi] of [[0,.17,.175],[-4,.215,.22]]){
    r.loft=loft
    const a=simulate(r.origin,r.shot(lo),r.course)
    const b=simulate(r.origin,r.shot(hi),r.course)
    const cut=p=>r.course.surface(p.x,p.z)
    assert.equal(cut(a.landing),'Light Rough')
    assert.equal(cut(b.landing),'Fairway')
    assert.equal(a.lie,'Fairway')
    assert.ok(Math.abs(a.distance-b.distance)<2*YARD)
  }
  r.loft=0
  const miss=simulate(r.origin,r.shot(.72),r.course)
  const touches=miss.events.filter(e=>e.type==='bounce').map(e=>r.course.surface(e.position.x,e.position.z))
  assert.deepEqual(touches,['Fairway','Light Rough','Light Rough'])
  assert.ok(miss.distance/YARD>186&&miss.distance/YARD<188)
})

test('short irons and wedges compress the same turf that supports the long wood skips',()=>{
  for(const hole of [1,2,3,4,6,8]){
    const contact=new Course(hole).fairwayContact
    for(const club of clubs.slice(8,13))for(const grade of [0,.08,-.08]){
      const c=bank('Fairway',grade,contact)
      const b=new BallFlight(start,launch({club}),c)
      let peak=0
      while(!b.done){
        b.step()
        if(b.bounces)peak=Math.max(peak,b.position.y-c.height(b.position.x,b.position.z)-RADIUS)
      }
      assert.equal(b.phase,'rest')
      assert.ok(peak<.8,club.name+' on '+hole)
      assert.ok(b.carry-b.distance<1*YARD)
      assert.ok(b.bounces<=5)
    }
  }
})

test('after repeated skips the remaining speed sets the last hop',()=>{
  const r=new Round(2)
  for(const [power,low,high] of [[.9,.002,.006],[1.05,.009,.013],[1.075,.012,.016]]){
    const b=new BallFlight(r.origin,r.shot(power),r.course)
    const peaks=[]
    while(!b.done){
      b.step()
      if(!b.bounces)continue
      const h=b.position.y-r.course.height(b.position.x,b.position.z)-RADIUS
      const i=b.bounces-1
      peaks[i]=Math.max(h,peaks[i]??0)
    }
    assert.ok(peaks[8]>low&&peaks[8]<high)
    assert.equal(b.bounces,10)
    assert.equal(b.phase,'rest')
    assert.equal(b.lie,'Fairway')
    for(let i=1;i<peaks.length;i++)assert.ok(peaks[i]<peaks[i-1])
  }
})

test('the same impact after any number of contacts gets the same rebound impulse',()=>{
  for(const lie of ['Path','Light Rough','Fairway']){
    const c=bank(lie,.08,new Course(2).fairwayContact)
    let reference
    for(const hits of [3,8,9,15]){
      const shot=launch({club:clubs[1]})
      const n=c.normal(0,0,new Vector3())
      shot.v.set(0,.08,-1).setLength(5).addScaledVector(n,-3.1)
      const b=new BallFlight(start,shot,c)
      b.bounces=hits
      b.rim=new Vector3(0,-.08,1).setLength(3)
      b.spin=3/RADIUS
      b.bounce()
      assert.equal(b.phase,'flight')
      reference??=b
      assert.ok(b.velocity.distanceTo(reference.velocity)<1e-9)
      assert.ok(b.rim.distanceTo(reference.rim)<1e-9)
    }
  }
})

test('a high steep drive compresses firm turf without producing an eight metre rebound',()=>{
  for(const hole of [1,2,3,4,6,8,9,11,16]){
    const turf=new Course(hole).fairwayContact
    for(const grade of [-.12,0,.12]){
      const c=bank('Fairway',grade,{...turf,verge:0})
      const n=c.normal(0,0,new Vector3())
      let last
      for(let i=0;i<=360;i++){
        const shot=launch({club:clubs[0]})
        const down=12+.05*i
        shot.v.set(0,grade,-1).setLength(17).addScaledVector(n,-down)
        const b=new BallFlight(start,shot,c)
        const energy=()=>b.velocity.lengthSq()+.4*(b.spin*RADIUS)**2
        const incoming=energy()
        b.bounce()
        assert.ok(energy()<=incoming+1e-8)
        assert.ok(b.velocity.dot(n)<8.2)
        if(last)assert.ok(b.velocity.distanceTo(last)<.12)
        last=b.velocity
      }
    }
  }
  const r=new Round(11)
  r.loft+=11
  const b=new BallFlight(r.origin,r.shot(1.1),r.course)
  let high=0
  while(!b.done){
    b.step()
    if(b.bounces)high=Math.max(high,b.position.y-r.course.height(b.position.x,b.position.z)-RADIUS)
  }
  assert.ok(high>.4&&high<1)
})

test('a ball rolling through the last skip also coasts for the unsupported part of a tick',()=>{
  const turf=new Course(15).fairwayContact
  for(const grade of [-.08,0,.08]){
    for(const [lie,first] of [['Fairway',880],['Light Rough',2273],['Rough',3538],['Green',329]]){
      const c=bank(lie,lie==='Green'?grade/4:grade,turf)
      c.greenContact=new Course(6).greenContact
      const n=c.normal(0,0,new Vector3())
      const tangent=new Vector3(0,n.z,-n.y)
      let last
      for(const i of [first-1,first]){
        const shot=launch({club:clubs[1]})
        shot.v.copy(tangent).multiplyScalar(4).addScaledVector(n,-i/1000)
        const b=new BallFlight(start,shot,c)
        b.bounces=4
        b.rim=tangent.clone().multiplyScalar(-4)
        b.spin=4/RADIUS
        b.bounce()
        if(i===first)assert.equal(b.phase,'flight')
        else {
          assert.equal(b.phase,'roll')
          assert.equal(b.rim,null)
          assert.ok(b.unloaded>.004)
        }
        while(!b.done)b.step()
        if(last)assert.ok(Math.abs(last-b.distance)<.009,lie+' on '+grade)
        last=b.distance
      }
    }
  }
})
