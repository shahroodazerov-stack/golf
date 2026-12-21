import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { BallFlight, DT, RADIUS, simulate } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'
import { cameraPose, cutTime } from '../src/render/director.js'

const drive=shots[37]
const near=(a,b,t)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)

test('the low drive climbs the eleventh fairway and runs out after the skips',()=>{
  const r=new Round(11)
  assert.equal(r.power,drive.power)
  assert.equal(r.aim,drive.aim)
  assert.equal(r.loft,drive.loft)
  const shot=r.shot()
  near(Math.asin(shot.v.y/shot.v.length())*180/Math.PI,6.90,.02)
  const b=new BallFlight(r.origin,shot,r.course)
  near(b.launchSpeed,79.85,.02)
  near(b.launchLoft*180/Math.PI,8.37,.02)
  near(b.spin*30/Math.PI,2290,1)
  near(cutTime(r)*30+drive.contact,drive.cut,.001)
  const peak=[]
  while(!b.done){
    const old=b.bounces
    const entry=old?null:b.velocity.clone()
    b.step()
    const p=b.position,h=p.y-r.course.height(p.x,p.z)-RADIUS
    assert.ok(h> -1e-8)
    if(!b.bounces)continue
    if(!old){
      const n=r.course.normal(b.landing.x,b.landing.z)
      near(-entry.dot(n),11.84,.06)
      near(b.velocity.dot(n),6.32,.06)
      near(b.velocity.clone().projectOnPlane(n).length()/entry.projectOnPlane(n).length(),.424,.005)
      assert.ok(b.rim.dot(b.velocity)<0)
    }
    const i=b.bounces-1
    peak[i]=Math.max(peak[i]??0,h)
  }
  const frames=b.events.filter(e=>e.type==='bounce').map(e=>e.time*30+drive.contact)
  // The HUD and tracer constrain the first impact. The early hops
  // are inferred from the pan and yardages. Only the late reversals
  // are distinct enough in the shade for a direct position check.
  assert.equal(frames.length,7)
  near(frames[0],23393.85,.47)
  for(const [i,f] of [23431,23451,23465,23477,23486,23493].entries())near(frames[i+1],f,1.3)
  for(const [i,h] of [1.935,.581,.284,.189,.128,.045,0].entries())near(peak[i],h,.011)
  assert.equal(b.phase,'rest')
  near(b.apex,20.55,.05)
  assert.equal(b.lie,'Fairway')
  assert.ok(b.position.distanceTo(r.predicted.position)<1e-8)
  assert.ok(b.position.distanceTo(new Vector3(-5.651420,8.457597,-258.578457))<.001)
})

test('the eleventh tracer and the late release stay aligned through both camera moves',()=>{
  const r=new Round(),replay=new Replay(r),lens=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [f,x,y] of [
    [23221,315,134],[23241,320,135],[23261,320,133],[23281,319,134],[23311,318,130],
    [23331,317,127],[23351,316,122],[23477,326,227.5],[23486,327.1,231.8],
    [23493,327.4,235.1],[23508,328,242.1],[23535,326.1,252.3],[23558,322.2,255.3],[23595,320.3,255.3]
  ]){
    replay.seek(f)
    cameraPose(lens,r)
    let top=r.current.clone().project(lens)
    if(f<drive.cut)for(const point of r.trail){
      const p=point.clone().project(lens)
      if(p.y>top.y)top=p
    }
    assert.ok(Math.hypot((1+top.x)*320-x,(1-top.y)*180-y)<(f<drive.cut?3.2:1.7),'frame '+f)
  }
})

test('live drives respond smoothly to small changes and stay in view on either side of the shoulder',()=>{
  const r=new Round(11)
  let last
  for(let i=-16;i<=16;i++){
    const b=simulate(r.origin,r.shot(1+i*.00025),r.course)
    assert.equal(b.phase,'rest')
    assert.equal(b.lie,'Fairway')
    if(last)assert.ok(last.position.distanceTo(b.position)<.085)
    last=b
  }
  const lens=new PerspectiveCamera(36,.5,.04,3000),q=new Vector3()
  for(const [power,angle,loft] of [[1,0,0],[.965,-.02,3],[.94,.05,-2],[1.075,.01,11],[.885,-.085,0]]){
    const live=new Round(11)
    live.aim+=angle
    live.loft+=loft
    live.fire(power)
    live.tick(live.windup+cutTime(live)+DT)
    while(live.state==='flight'){
      cameraPose(lens,live)
      const p=live.current.clone().project(lens)
      assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.86)
      for(let i=1;i<30;i++){
        q.lerpVectors(lens.position,live.current,i/30)
        assert.ok(q.y>live.course.height(q.x,q.z))
      }
      live.tick(8*DT)
    }
  }
})
