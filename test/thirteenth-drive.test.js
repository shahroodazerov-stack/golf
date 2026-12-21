import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { BallFlight, DT, RADIUS, simulate } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'
import { cameraPose, cutTime } from '../src/render/director.js'

const drive=shots[44]
const near=(a,b,t)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)

test('the thirteenth turns back across the fairway after the first kick',()=>{
  const r=new Round(13)
  assert.equal(r.aim,drive.aim)
  assert.equal(r.loft,drive.loft)
  r.fire(1)
  near(cutTime(r)*30+drive.contact,drive.cut,.001)
  const shot=r.shot(),b=new BallFlight(r.origin,shot,r.course)
  near(Math.asin(shot.v.y/shot.v.length())*180/Math.PI,10.91,.02)
  near(b.launchSpeed,85.62,.02)
  near(b.launchLoft*180/Math.PI,12.28,.02)
  near(b.launchYaw*180/Math.PI,2.327,.005)
  near(b.spin*30/Math.PI,2290,1)
  const peaks=[]
  while(!b.done){
    const entry=b.bounces?null:b.velocity.clone()
    b.step()
    const p=b.position,h=p.y-r.course.height(p.x,p.z)-RADIUS
    assert.ok(h> -1e-8)
    if(!b.bounces)continue
    if(entry){
      const n=r.course.normal(b.landing.x,b.landing.z)
      near(b.landing.x,19.88,.03)
      near(-entry.dot(n),17.98,.07)
      near(b.velocity.dot(n),5.51,.07)
      near(b.velocity.clone().projectOnPlane(n).length()/entry.projectOnPlane(n).length(),.347,.005)
      assert.ok(b.rim.dot(b.velocity)<0)
    }
    const i=b.bounces-1
    peaks[i]=Math.max(peaks[i]??0,h)
  }
  // Yardage rate locates the first strike. The first return is an
  // estimate under compression. Later low arcs are constrained by
  // the ball and shadow separating on the run towards the green.
  const frames=b.events.filter(e=>e.type==='bounce').map(e=>e.time*30+drive.contact)
  near(frames[0],27332.93,.38)
  for(const [i,f] of [27365,27384,27400,27413,27424,27433,27440].entries())near(frames[i+1],f,1.6)
  for(const [i,h] of [1.468,.517,.333,.235,.172,.125,.058].entries())near(peaks[i],h,.013)
  for(let i=1;i<peaks.length;i++)assert.ok(peaks[i]<peaks[i-1])
  assert.equal(b.phase,'rest')
  near(b.apex,29.74,.05)
  assert.equal(b.lie,'Fairway')
  assert.ok(b.position.distanceTo(r.predicted.position)<1e-8)
  assert.ok(b.position.distanceTo(new Vector3(14.343730,1.755041,-296.867899))<.001)
})

test('the thirteenth tracer, high landing camera and run down the bank track the flight',()=>{
  const r=new Round(),replay=new Replay(r),lens=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [f,x,y] of [
    [27136,324.5,136.8],[27155,321.5,136.8],[27173,320.5,136.8],
    [27195,321,136.8],[27234,320.7,140.3],[27258,320.7,150.3],
    [27283,319.6,233.8],[27300,319,215],[27319,319,198.7],[27333,319,196.8],
    [27435,249,229.4],[27485,264,247.4],[27515,289,266.4],[27535,308.5,277.1]
  ]){
    replay.seek(f)
    cameraPose(lens,r)
    const p=r.current.clone().project(lens)
    assert.ok(Math.hypot((1+p.x)*320-x,(1-p.y)*180-y)<1.8,'frame '+f)
  }
})

test('the thirteenth stays in view on nearby drives and misses into the sand',()=>{
  const r=new Round(13)
  let last
  for(let i=-12;i<=12;i++){
    const b=simulate(r.origin,r.shot(1+i*.0001),r.course)
    assert.equal(b.lie,'Fairway')
    if(last){
      assert.ok(last.position.distanceTo(b.position)<.12)
      near(last.carry,b.carry,.035)
    }
    last=b
  }
  const lens=new PerspectiveCamera(36,.56,.04,3000),sight=new Vector3()
  for(const [power,angle,loft] of [[1,0,0],[1,.069,0],[.97,.091,0],[.922,-.05,0],[.845,-.01,-3]]){
    const live=new Round(13)
    live.aim+=angle
    live.loft+=loft
    live.fire(power)
    assert.equal(live.predicted.lie,angle>0?'Bunker':'Fairway')
    assert.ok(live.predicted.time<28)
    live.tick(live.windup+cutTime(live)+DT)
    while(live.state==='flight'){
      cameraPose(lens,live)
      const p=live.current.clone().project(lens)
      assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.95)
      for(let i=1;i<30;i++){
        sight.lerpVectors(lens.position,live.current,i/30)
        assert.ok(sight.y>live.course.height(sight.x,sight.z))
      }
      live.tick(8*DT)
    }
    assert.equal(live.state,'result')
    assert.equal(live.ball.phase,'rest')
  }
})

test('the three right traps and long left bunker have distinct playable lips',()=>{
  const c=new Round(13).course
  for(const [x,d] of [[41.6,300.9],[45.6,284.2],[42.9,269],[-13,281],[-7,306]]){
    assert.equal(c.surface(x,-d),'Bunker')
  }
  for(const [x,d] of [[43,291.3],[44,276],[19.9,269.1],[15,296]]){
    assert.ok(c.sand(x,d)>0)
    assert.notEqual(c.surface(x,-d),'Bunker')
  }
})
