import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { BallFlight, DT, RADIUS, YARD, simulate } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'
import { cameraPose, cutTime } from '../src/render/director.js'

const drive=shots[25]
const near=(a,b,t)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)
const camera=()=>new PerspectiveCamera(36,16/9,.04,3000)

test('the raised three wood carries to the ledge and loses height on every skip',()=>{
  const r=new Round(8)
  r.aim=drive.aim
  r.fire()
  assert.equal(r.power,drive.power)
  assert.equal(r.loft,drive.loft)
  const b=new BallFlight(r.origin,r.shot(),r.course)
  const peak=[]
  let entry
  while(!b.done){
    const prior=b.bounces
    if(!prior)entry=b.velocity.clone()
    b.step()
    const p=b.position,h=p.y-r.course.height(p.x,p.z)-RADIUS
    assert.ok(h> -1e-8)
    if(!b.bounces)continue
    if(!prior){
      const n=r.course.normal(b.landing.x,b.landing.z)
      near(-entry.dot(n),13.24,.07)
      near(b.velocity.dot(n),6.33,.05)
      near(b.velocity.clone().projectOnPlane(n).length()/entry.projectOnPlane(n).length(),.35,.006)
      assert.ok(b.rim.dot(b.velocity)<0)
    }
    const j=b.bounces-1
    peak[j]=Math.max(peak[j]??0,h)
  }
  // Successive changes of vertical velocity on the film. The very
  // last supported contact is below the visible/audible threshold.
  const impacts=b.events.filter(e=>e.type==='bounce')
  const observed=[16419.1,16456.4,16475.37,16488.1,16498.06,16507,16513]
  assert.equal(impacts.length,observed.length)
  for(const [i,f] of observed.entries())near(30*impacts[i].time+drive.contact,f,.35)
  for(const [i,h] of [1.94,.50,.22,.143,.105,.052].entries())near(peak[i],h,.012)
  for(let i=1;i<peak.length;i++)assert.ok(peak[i]<peak[i-1])
  assert.ok(peak[6]<.003)
  near(b.apex-r.origin.y,18,.2)
  near(b.carry/YARD,220.8,.15)
  assert.equal(b.lie,'Fairway')
  assert.equal(b.phase,'rest')
  assert.ok(b.position.distanceTo(r.predicted.position)<1e-8)
  assert.ok(b.position.distanceTo(new Vector3(-.322992,8.919756,-224.748858))<.001)
})

test('grazing woods lose speed through the slide even before they grip',()=>{
  const r=new Round(8)
  let previous=0
  for(let i=50;i<=97;i++){
    const b=simulate(r.origin,r.shot(i/100),r.course)
    assert.equal(b.phase,'rest')
    assert.ok(b.distance>previous,'power '+i)
    if(i===50)near(b.distance/YARD,129,5)
    if(i===94)near(b.distance/YARD,246,.5)
    previous=b.distance
  }
  r.loft-=4
  const punch=simulate(r.origin,r.shot(.6),r.course)
  assert.ok(punch.distance/YARD<164)
  assert.ok(punch.carry/YARD>80)
})

test('the moving camera keeps the rebound visible instead of following its height',()=>{
  const r=new Round(),replay=new Replay(r),lens=camera()
  for(const [frame,x,y] of [
    [16384,319.6,234.3],[16395,321.2,184.9],[16419,320.4,200.7],
    [16424,322,167.8],[16429,324.3,137.2],[16439,328,102.1],
    [16450,330,141.8],[16456,330.1,195],[16465,330.6,180.3],
    [16475,330.6,206.8],[16481,329.8,199.3],[16488,328.8,211.6],
    [16507,327.4,217],[16530,325.9,226.4],[16592,320.9,273.2],[16616,319.5,278]
  ]){
    replay.seek(frame)
    cameraPose(lens,r)
    const p=r.current.clone().project(lens)
    assert.ok(Math.hypot((1+p.x)*320-x,(1-p.y)*180-y)<1.6,'frame '+frame)
    if(frame===16439){
      const eye=lens.position.clone()
      r.current.y-=.4
      cameraPose(lens,r)
      assert.ok(lens.position.distanceTo(eye)<1e-8)
      assert.ok(r.current.clone().project(lens).y<p.y-.06)
      r.current.y+=.4
    }
  }
})

test('the live camera sees the full release on the ledge and over the lip',()=>{
  const lens=camera(),q=new Vector3()
  for(const [power,aim,loft] of [[.68,0,0],[.78,.04,4],[.94,0,0],[.94,-.045,-4],[1,0,0],[1.075,.04,4]]){
    const r=new Round(8)
    r.aim+=aim
    r.loft+=loft
    r.fire(power)
    r.tick(r.windup+cutTime(r)+DT)
    let low=Infinity,high=-Infinity,eye
    while(r.state==='flight'){
      cameraPose(lens,r)
      if(eye)assert.ok(eye.distanceTo(lens.position)<2)
      eye=lens.position.clone()
      const p=r.current.clone().project(lens)
      assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.80)
      if(r.ball.bounces===1){
        low=Math.min(low,p.y)
        high=Math.max(high,p.y)
      }
      for(let i=1;i<30;i++){
        q.lerpVectors(lens.position,r.current,i/30)
        assert.ok(q.y>r.course.height(q.x,q.z))
      }
      r.tick(8*DT)
    }
    assert.ok(high-low>.25)
    assert.equal(r.ball.phase,power>=1?'penalty':'rest')
  }
})
