import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { BallFlight, DT, RADIUS, simulate } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'
import { cameraPose, cutTime } from '../src/render/director.js'

const near=(a,b,t)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)

test('fourteen plays both woods in succession with a softer second landing uphill',()=>{
  const r=new Round(14)
  for(const upper of [false,true]){
    const shot=shots[upper?49:48]
    assert.equal(r.lie,upper?'Fairway':'Tee Box')
    assert.equal(r.club.index,1)
    assert.equal(r.loft,shot.loft)
    assert.equal(r.power,1)
    r.fire(shot.power)
    near(cutTime(r)*30+shot.contact,shot.cut,.01)
    const b=new BallFlight(r.origin,r.shot(),r.course)
    near(b.launchSpeed,upper?71.98:73.29,.02)
    near(b.spin*30/Math.PI,upper?3226:3200,1)
    const peaks=[]
    while(!b.done){
      const entry=b.bounces?null:b.velocity.clone()
      b.step()
      const p=b.position,h=p.y-r.course.height(p.x,p.z)-RADIUS
      assert.ok(h> -1e-8)
      if(!b.bounces)continue
      if(entry){
        const n=r.course.normal(b.landing.x,b.landing.z)
        near(-entry.dot(n),upper?13.96:15.04,.07)
        near(b.velocity.dot(n),upper?5.50:5.95,.07)
        near(b.velocity.clone().projectOnPlane(n).length()/entry.projectOnPlane(n).length(),upper?.317:.345,.005)
        assert.ok(b.rim.dot(b.velocity)<0)
      }
      const i=b.bounces-1
      peaks[i]=Math.max(peaks[i]??0,h)
    }
    // Rate changes on the yardage display locate first impact.
    // Ball and shadow motion constrain later skips, less clearly
    // at the start of the lower run and at the last small hops.
    const frames=b.events.filter(e=>e.type==='bounce').map(e=>e.time*30+shot.contact)
    near(frames[0],upper?30245.32:29637.77,.39)
    const returns=upper?[30277,30293,30305,30314,30321,30326]:[29674,29692,29706,29717,29727,29734]
    for(const [i,f] of returns.entries())near(frames[i+1],f,1.7)
    const heights=upper?[1.434,.365,.191,.119,.08,.035]:[1.841,.433,.247,.176,.136,.088,.018]
    for(const [i,h] of heights.entries())near(peaks[i],h,.014)
    for(let i=1;i<peaks.length;i++)assert.ok(peaks[i]<peaks[i-1])
    assert.equal(b.phase,'rest')
    near(b.apex,upper?30:26.01,.04)
    near(b.distance-b.carry,upper?16.57:27.86,.04)
    const finish=upper?new Vector3(128.444229,10.327023,-435.326539):new Vector3(-31.483815,-.404252,-260.609108)
    r.tick(45)
    assert.ok(b.position.distanceTo(finish)<.001)
    assert.ok(r.current.distanceTo(finish)<.001)
    r.advance()
  }
  assert.equal(r.type,'Pitch')
  near(r.target,33.12,.12)
})

test('the upper fairway has no abrupt rollback at a fraction under full power',()=>{
  const r=new Round(14)
  r.fire()
  r.tick(45)
  r.advance()
  let last
  for(let i=-14;i<=14;i++){
    const b=simulate(r.origin,r.shot(.99805+i*.00005),r.course)
    assert.equal(b.phase,'rest')
    assert.equal(b.lie,'Fairway')
    if(last){
      assert.ok(last.position.distanceTo(b.position)<.035)
      near(last.carry,b.carry,.018)
    }
    last=b
  }
  const turf=r.course.fairwayContact
  for(const d of [275,350,410]){
    const left=turf.at(0,d-.01),right=turf.at(0,d+.01)
    for(const key of ['floor','restitution','support','mark','scuff'])near(left[key],right[key],.0002)
    near(turf.resistance(0,d-.01),turf.resistance(0,d+.01),.0001)
  }
})

test('the two lower tracer arcs on fourteen stay in the launch view',()=>{
  const r=new Round(),replay=new Replay(r),lens=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [f,x,y] of [
    [29442,320.5,129.5],[29482,320.5,129.5],[29522,319.5,126.5],[29582,319.5,110.5],
    [30062,321.5,129.5],[30102,321.5,128.5],[30142,320.5,126.5],[30202,320.5,112.5]
  ]){
    replay.seek(f)
    cameraPose(lens,r)
    const highest=[...r.trail,r.current].map(p=>p.clone().project(lens)).reduce((a,b)=>a.y>b.y?a:b)
    assert.ok(Math.hypot((1+highest.x)*320-x,(1-highest.y)*180-y)<2.5,'frame '+f)
  }
})

test('the live reverse views follow shifted fairway and rough landings on both grades',()=>{
  const lens=new PerspectiveCamera(36,.5625,.04,3000),p=new Vector3()
  for(const upper of [false,true])for(const [angle,power] of [[0,1],[-.1,.94],[.085,.88],[.01,.77]]){
    const r=new Round(14)
    if(upper){
      r.fire()
      r.tick(45)
      r.advance()
    }
    r.aim+=angle
    r.fire(power)
    r.tick(r.windup+cutTime(r)+DT)
    while(r.state==='flight'){
      cameraPose(lens,r)
      p.copy(r.current).project(lens)
      assert.ok(Math.abs(p.x)<.9&&Math.abs(p.y)<.95)
      for(let i=1;i<30;i++){
        p.lerpVectors(lens.position,r.current,i/30)
        assert.ok(p.y>r.course.height(p.x,p.z))
      }
      r.tick(8*DT)
    }
    assert.equal(r.state,'result')
    assert.equal(r.ball.phase,'rest')
  }
})
