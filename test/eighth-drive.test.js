import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { BallFlight, DT, RADIUS, YARD, simulate } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'
import { cameraPose, cutTime } from '../src/render/director.js'
import { surfaceMesh } from '../src/render/terrain.js'
import { WaterImpact } from '../src/render/water-impact.js'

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

test('the diagonal ledge separates playable grass, the rock face and open water',()=>{
  const r=new Round(8),c=r.course
  for(const [x,d] of [[-6,246.04],[0,242.3],[12,234.7],[22,230.5],[39,224.3]]){
    assert.equal(c.surface(x,-d+1.2),'Fairway')
    assert.ok(c.height(x,-d+1.2)>8)
    assert.equal(c.surface(x,-d-1.8),'Rocks')
    assert.equal(c.surface(x,-d-9),'Water')
    assert.ok(c.height(x,-d-9)<c.sea)
  }
  const layup=simulate(r.origin,r.shot(.97),c)
  assert.equal(layup.phase,'rest')
  assert.equal(layup.lie,'Fairway')
  const miss=simulate(r.origin,r.shot(.98),c)
  assert.equal(miss.phase,'penalty')
  assert.equal(miss.lie,'Water')
})

test('the rendered edge of the fairway supports the ball before it drops',()=>{
  const c=new Round(8).course
  const {geom}=surfaceMesh(c),vertices=geom.getAttribute('position')
  const a=new Vector3(),b=new Vector3(),d=new Vector3(),p=new Vector3()
  let bank=0
  for(let j=0;j<geom.index.count;j+=3){
    a.fromBufferAttribute(vertices,geom.index.getX(j))
    b.fromBufferAttribute(vertices,geom.index.getX(j+1))
    d.fromBufferAttribute(vertices,geom.index.getX(j+2))
    p.copy(a).add(b).add(d).divideScalar(3)
    assert.ok(b.sub(a).cross(d.sub(a)).y>0)
    if(Math.abs(p.x)>12||Math.abs(c.shelfEdge(p.x)+p.z)>1)continue
    const edge=c.shore(p.x,-p.z)
    if(edge<2.01||edge>3.5)continue
    near(c.height(p.x,p.z),p.y,.001)
    bank++
  }
  assert.ok(bank>200)
  geom.dispose()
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
  for(const [power,aim,loft] of [[.68,0,0],[.78,.04,4],[.94,0,0],[.94,-.045,-4],[1,0,0],[1.075,.04,4],[1.075,-.045,0],[1.075,-.045,4]]){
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

test('an overhit tee shot leaves the ledge in one arc, splashes once and re-tees',()=>{
  const r=new Round(8),lens=camera()
  const preferred=r.predicted.position
  r.fire(1)
  r.tick(r.windup)
  const b=r.ball
  let release,carry,bounces
  while(r.state==='flight'){
    const rolling=b.phase==='roll'
    const v=b.velocity.clone()
    r.tick(DT)
    if(rolling&&b.phase==='flight'){
      assert.equal(release,undefined)
      release=b.time
      carry=b.carry
      bounces=b.bounces
      near(v.length(),2.64,.035)
      near(b.position.y-r.course.sea-RADIUS,32.48,.025)
      assert.ok(v.distanceTo(b.velocity)<.043)
      assert.ok(b.rim.dot(v)<0)
    }
    if(release&&r.state==='flight'){
      assert.equal(b.phase,'flight')
      assert.ok(b.velocity.y<0)
      assert.ok(b.position.y>r.course.sea+RADIUS)
    }
  }
  assert.equal(b.phase,'penalty')
  assert.equal(r.strokes,2)
  assert.equal(b.bounces,bounces)
  assert.equal(b.carry,carry)
  assert.equal(b.lie,'Water')
  near(b.time-release,2.64,.018)
  const [splash]=r.events.filter(e=>e.type==='splash')
  assert.equal(r.events.filter(e=>e.time>release).length,1)
  assert.ok(splash.time>b.time-DT&&splash.time<=b.time)
  assert.ok(splash.speed>20)
  assert.equal(splash.position.y,r.course.sea+RADIUS)
  assert.ok(splash.position.equals(r.current))
  assert.deepEqual(r.current,r.predicted.position)
  cameraPose(lens,r)
  const p=r.current.clone().project(lens)
  assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.16)
  assert.ok(lens.position.distanceTo(r.current)<10)
  const spray=new WaterImpact(new Scene())
  spray.update(b,.2,360)
  assert.ok(spray.root.visible)
  assert.equal(spray.root.position.y,r.course.sea)
  near(spray.root.position.distanceTo(r.current),RADIUS,1e-8)
  spray.update(b,1.9,360)
  assert.equal(spray.root.visible,false)
  r.advance()
  spray.update(r.ball,0,360)
  assert.equal(spray.root.visible,false)
  assert.ok(r.origin.equals(r.course.tee))
  assert.ok(r.predicted.position.equals(preferred))
})
