import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { BallFlight, CHECK_LOFT, clubs, launch, RADIUS, simulate, YARD } from '../src/game/physics.js'
import { Round, driverTeeLoft } from '../src/game/round.js'
import { shots } from '../src/game/replay.js'

const fullBag=clubs.slice(0,-1)
const origin=new Vector3(0,RADIUS,0)
const flat={
  height:()=>0,normal:(x,z,n)=>n.set(0,1,0),
  surface:()=> 'Fairway',pin:new Vector3(0,0,-1000)
}
const play=(club,inputs={},surface='Fairway')=>
  simulate(origin,launch({club,...inputs}),{...flat,surface:()=>surface})

test('a small loft change keeps full and partial drives on a continuous arc',()=>{
  // Two filmed drives have lofts in this range but very different lifts.
  for(const power of [.5,.8,1]){
    const low=play(clubs[0],{loft:.8,power})
    const high=play(clubs[0],{loft:1,power})
    assert.ok(high.apex>low.apex)
    assert.ok(Math.abs(low.carry-high.carry)<2*YARD)
    assert.ok(Math.abs(low.distance-high.distance)<YARD)
  }
  for(const club of fullBag){
    const low=launch({club,loft:-8})
    const high=launch({club,loft:12})
    assert.ok(low.v.y>0 && low.v.y<high.v.y,club.name)
    assert.ok(low.spin>0 && low.spin<high.spin,club.name)
  }
})

test('the nine driver tees reproduce their filmed launch and allow loft changes',()=>{
  const drives=shots.filter(s=>s.club===0)
  const holes=Object.keys(driverTeeLoft).map(Number)
  assert.equal(drives.length,9)
  assert.equal(holes.length,drives.length)
  for(const [i,hole] of holes.entries()){
    const r=new Round(hole)
    const {aim,power,loft}=drives[i]
    assert.equal(r.club,clubs[0])
    assert.equal(r.loft,loft)
    r.aim=aim
    const reference=launch({club:clubs[0],aim,power,loft,profileLoft:loft,wind:r.course.wind})
    assert.deepEqual(r.shot(power),reference)
    const carry=simulate(origin,reference,flat).carry
    r.adjust(0,0,0,.02)
    assert.ok(r.shot(power).v.y>reference.v.y)
    assert.ok(Math.abs(simulate(origin,r.shot(power),flat).carry-carry)<YARD)
    r.changeClub(1)
    assert.equal(r.loft,0)
    r.changeClub(-1)
    assert.equal(r.loft,loft)
  }
})

test('a low partial strike stays controllable on the sixth tee',()=>{
  for(const loft of [-8,-4,0,8]){
    let previous=0
    for(const power of [.3,.45,.5,.55,.6,.65,.7,.8,.9,1,1.075]){
      const ball=play(clubs[0],{loft,power,profileLoft:driverTeeLoft[6]})
      assert.ok(ball.carry>previous)
      previous=ball.carry
    }
  }
})

test('the 56° wedge checks gradually with changing loft and spin',()=>{
  const wedge=(loft,power)=>play(clubs[11],{loft,power},'Green')
  for(const boundary of [0,7.5]){
    for(const power of [.5,.85,1]){
      const low=wedge(boundary-.00001,power),high=wedge(boundary+.00001,power)
      assert.ok(low.position.distanceTo(high.position)<.001)
    }
  }
  for(const loft of [CHECK_LOFT,9.82]){
    const full=wedge(loft,1),partial=wedge(loft,.5)
    assert.ok(full.carry-full.distance>1.5)
    assert.ok(partial.distance>partial.carry)
  }
})

test('deep lies reduce spin more than ball speed and wedges release farther',()=>{
  for(const club of fullBag){
    let ratio=Infinity,carry=Infinity,run=0
    for(const lie of [1,.93,.78,.72]){
      const launchData=launch({club,lie})
      const ball=play(club,{lie},'Green')
      const next=launchData.spin/launchData.v.length()
      assert.ok(next<ratio && ball.carry<carry,club.name)
      if(club.index>=10)assert.ok(ball.distance-ball.carry>run,club.name)
      ratio=next
      carry=ball.carry
      run=ball.distance-ball.carry
    }
  }
})

test('a hard path releases farther than turf, long grass or sand across the bag',()=>{
  for(const club of fullBag){
    for(const power of [.25,1]){
      let previous=Infinity
      for(const surface of ['Path','Fairway','Light Rough','Rough','Bunker']){
        const ball=play(club,{power},surface)
        assert.equal(ball.phase,'rest')
        assert.ok(ball.distance<previous,club.name+' on '+surface)
        previous=ball.distance
      }
    }
  }
})

test('wedge impact dissipates energy even when backspin reverses the ball',()=>{
  const energy=ball=>ball.velocity.lengthSq()+.4*(ball.spin*RADIUS)**2
  const green={...flat,surface:()=> 'Green'}
  for(const loft of [CHECK_LOFT,0,9.82]){
    const ball=new BallFlight(origin,launch({club:clubs[11],loft}),green)
    while(!ball.done){
      const n=ball.bounces,before=energy(ball)
      ball.step()
      if(ball.bounces>n)assert.ok(energy(ball)<before)
    }
    assert.ok(ball.bounces>1)
    assert.equal(ball.phase,'rest')
  }
})

test('wind and spin-axis tilt mirror across the launch line for the full bag',()=>{
  for(const club of fullBag){
    const shot=sign=>play(club,{shape:sign*10,wind:new Vector3(sign*3,0,0)})
    const left=shot(-1),right=shot(1)
    assert.ok(left.position.x<0 && right.position.x>0)
    assert.equal(left.position.x,-right.position.x)
    assert.equal(left.position.z,right.position.z)
  }
})

test('driver profiles meet continuously in carry, curve and rebound',()=>{
  const grass={...flat,fairwayContact:{
    floor:.42,restitution:.93,knee:3.89,mark:.06,scuff:.03,support:1.87,friction:1.36
  }}
  // Moving the slider normally keeps the preset fixed. Also exercise
  // the interpolation that selects a preset between two measured drives.
  const landing=(loft,power)=>{
    const shot=launch({club:clubs[0],profileLoft:loft,loft,power})
    const b=new BallFlight(origin,shot,grass)
    while(!b.bounces&&!b.done)b.step()
    assert.ok(b.landing)
    return b
  }
  for(const level of [-7.75,-5.8,-4.98,-4.79,-3.2,-3.04,-1.92,-1.26,-.96,-.62,0,.36,.37,.76,.78,1.33,1.35,2.45,2.5,10.7]){
    for(const power of [.6,1,1.07]){
      const left=landing(level-.000001,power),right=landing(level+.000001,power)
      assert.ok(left.landing.distanceTo(right.landing)<.0001)
      assert.ok(left.velocity.distanceTo(right.velocity)<.0001)
    }
  }
})
