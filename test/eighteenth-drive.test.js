import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { BallFlight, DT, RADIUS, simulate } from '../src/game/physics.js'
import { closingPine } from '../src/game/course.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'
import { cameraPose, cutTime } from '../src/render/director.js'

const drive=shots[62]
const near=(a,b,t)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)

test('the eighteenth drive checks on the bank before rolling around the corner',()=>{
  const r=new Round(18)
  assert.equal(r.aim,drive.aim)
  assert.equal(r.loft,drive.loft)
  r.fire(1)
  near(cutTime(r)*30+drive.contact,drive.cut,.01)
  const shot=r.shot(),b=new BallFlight(r.origin,shot,r.course)
  near(Math.asin(shot.v.y/shot.v.length())*180/Math.PI,12.168,.02)
  near(b.launchSpeed,80.356,.02)
  near(b.launchLoft*180/Math.PI,13.63,.02)
  near(b.launchYaw*180/Math.PI,1.155,.005)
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
      near(b.landing.x,-8.756,.03)
      near(-entry.dot(n),17.06,.07)
      near(b.velocity.dot(n),6.75,.07)
      near(b.velocity.clone().projectOnPlane(n).length()/entry.projectOnPlane(n).length(),.338,.005)
      assert.ok(b.rim.dot(b.velocity)<0)
    }
    const i=b.bounces-1
    peaks[i]=Math.max(peaks[i]??0,h)
  }
  // The distance counter breaks near 39260. The second contact is
  // inferred from the long first arc and the ball rising at 39304.
  // The next three can be bracketed by the visible changes in slope.
  const impacts=b.events.filter(e=>e.type==='bounce')
  for(const [i,frame] of [39259.98,39299.6,39321.7,39337.7,39350.8].entries()){
    near(drive.contact+impacts[i].time*30,frame,i===0?.22:1)
  }
  near(peaks[0],2.22,.02)
  near(peaks[1],.659,.02)
  for(let i=1;i<peaks.length;i++)assert.ok(peaks[i]<peaks[i-1])
  assert.equal(b.phase,'rest')
  near(b.apex,30.73,.03)
  near(b.distance-b.carry,32.22,.04)
  r.tick(45)
  assert.ok(b.position.distanceTo(new Vector3(-15.432895,-1.348991,-296.886285))<.001)
  assert.ok(b.position.distanceTo(r.current)<1e-8)
  r.advance()
  assert.equal(r.lie,'Fairway')
  near(r.target,194,.5)
})

test('small changes in driver power on eighteen vary both carry and rollout smoothly',()=>{
  const r=new Round(18)
  let last
  for(let i=-12;i<=12;i++){
    const b=simulate(r.origin,r.shot(1+i*.00005),r.course)
    assert.equal(b.phase,'rest')
    assert.equal(b.lie,'Fairway')
    if(last){
      assert.ok(last.position.distanceTo(b.position)<.015)
      near(last.carry,b.carry,.014)
    }
    last=b
  }
})

test('the tee tracer and reverse pan on eighteen follow the measured arc',()=>{
  const r=new Round(),replay=new Replay(r),lens=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [f,x,y] of [
    [39070,323.5,134.5],[39098,319.5,135.5],[39123,320.5,135.5],
    [39145,321.5,133.5],[39171,322.5,128.5],[39210,324.5,118.5],
    [39216,318.4,181.3],[39260,314,212.9],[39263,317.2,195.8],
    [39304,317.7,198.9],[39312,317.5,196.9],[39321,317.1,206.2],
    [39329,317.2,204.6],[39338,316.9,211.4],[39350,316.8,214.7],
    [39375,315.6,224.5],[39390,315.3,231.5],[39452,319.3,254.4]
  ]){
    replay.seek(f)
    cameraPose(lens,r)
    const p=r.current.clone().project(lens)
    if(f<drive.cut){
      for(const q of r.trail){
        const tip=q.clone().project(lens)
        if(tip.y>p.y)p.copy(tip)
      }
    }
    assert.ok(Math.hypot((1+p.x)*320-x,(1-p.y)*180-y)<(f<drive.cut?3.2:1.8),'frame '+f)
  }
})

test('the reverse angle keeps drives on either side of the bank visible',()=>{
  const lens=new PerspectiveCamera(36,16/9,.04,3000),p=new Vector3()
  for(const [angle,power] of [[0,1],[-.035,.94],[.085,.88],[.01,.77]]){
    const r=new Round(18)
    r.aim+=angle
    r.fire(power)
    r.tick(r.windup+cutTime(r)+DT)
    while(r.state==='flight'){
      for(const aspect of [16/9,9/16]){
        lens.aspect=aspect
        cameraPose(lens,r)
        p.copy(r.current).project(lens)
        assert.ok(Math.abs(p.x)<.9&&Math.abs(p.y)<.95)
      }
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

test('a rightward drive reaches the sand on its first skip and stops in the bunker',()=>{
  const r=new Round(18)
  r.aim+=.08
  const b=new BallFlight(r.origin,r.shot(.95),r.course)
  while(!b.bounces)b.step()
  assert.equal(b.lie,'Fairway')
  const carry=b.carry
  while(!b.done)b.step()
  assert.equal(b.bounces,2)
  assert.equal(b.carry,carry)
  assert.equal(b.lie,'Bunker')
  assert.equal(b.phase,'rest')
  assert.equal(b.spin,0)
})

test('the inlet is open between the near bank and the closing tee in the reverse view',()=>{
  const r=new Round(),replay=new Replay(r),lens=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [f,x,y] of [[39260,234,122],[39321,289,108],[39460,450,105]]){
    replay.seek(f)
    cameraPose(lens,r)
    const [px,d,h]=closingPine
    const p=new Vector3(px,r.course.height(px,-d)+h,-d).project(lens)
    near((1+p.x)*320,x,3)
    near((1-p.y)*180,y,3)
  }
  replay.seek(39321)
  cameraPose(lens,r)
  function seesWater(x,y){
    const p=new Vector3(),eye=lens.position
    const ray=new Vector3(x/320-1,1-y/180,.5).unproject(lens).sub(eye).normalize()
    const far=(r.course.sea-eye.y)/ray.y
    assert.ok(far>0&&far<400)
    for(let t=0;t<far;t+=.5){
      p.copy(eye).addScaledVector(ray,t)
      if(p.y<r.course.height(p.x,p.z))return false
    }
    return true
  }
  assert.ok(seesWater(603,207))
  assert.ok(!seesWater(603,226))
  assert.ok(!seesWater(480,207))
})

test('a short drive on eighteen can catch water or rocks before clearing the inlet',()=>{
  const r=new Round(18),tee=r.origin.clone()
  for(const [power,lie] of [[.36,'Water'],[.46,'Rocks']]){
    r.fire(power)
    r.tick(25)
    assert.equal(r.state,'result')
    assert.equal(r.ball.phase,'penalty')
    assert.equal(r.ball.lie,lie)
    r.advance()
    assert.equal(r.lie,'Tee Box')
    assert.ok(r.origin.equals(tee))
    assert.equal(r.loft,drive.loft)
    assert.equal(r.aim,drive.aim)
  }
  assert.equal(r.strokes,4)
  r.fire(.51)
  r.tick(25)
  assert.equal(r.ball.phase,'rest')
  assert.equal(r.ball.lie,'Fairway')
  assert.equal(r.strokes,5)
})
