import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { BallFlight, DT, RADIUS, simulate } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'
import { cameraPose, cutTime } from '../src/render/director.js'
import { Tracer } from '../src/render/guide.js'

const drive=shots[57]
const near=(a,b,t)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)

test('the running three-wood checks on the sixteenth shelf and skips down into the rough',()=>{
  const r=new Round(16)
  assert.equal(r.power,drive.power)
  assert.equal(r.aim,drive.aim)
  assert.equal(r.loft,drive.loft)
  const b=new BallFlight(r.origin,r.shot(),r.course)
  near(b.launchSpeed,66.50,.02)
  near(b.launchLoft*180/Math.PI,10.76,.03)
  near(b.spin*30/Math.PI,3149,2)
  near(cutTime(r)*30+drive.contact,34921,.001)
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
      near(-entry.dot(n),16.89,.06)
      near(b.velocity.dot(n),7.61,.06)
      near(b.velocity.clone().projectOnPlane(n).length()/entry.projectOnPlane(n).length(),.376,.005)
      assert.ok(b.rim.dot(b.velocity)<0)
    }
    const j=b.bounces-1
    peak[j]=Math.max(peak[j]??0,h)
  }
  const frames=b.events.filter(e=>e.type==='bounce').map(e=>e.time*30+drive.contact)
  // The tracer and the yardage break constrain touchdown. Five sharp
  // vertical reversals are visible. The final two are faint estimates.
  assert.equal(frames.length,8)
  near(frames[0],34978.05,.75)
  for(const [i,f] of [35022.58,35045.68,35063.31,35078.34,35092.38].entries())near(frames[i+1],f,.35)
  near(frames[6],35103.6,1.2)
  near(frames[7],35108.8,1.2)
  for(const [i,h] of [2.761,.662,.404,.327,.262,.170,.046,0].entries())near(peak[i],h,.012)
  assert.equal(b.phase,'rest')
  near(b.apex,19.73,.05)
  assert.equal(b.lie,'Rough')
  assert.ok(b.position.distanceTo(r.predicted.position)<1e-8)
  assert.ok(b.position.distanceTo(new Vector3(5.126367,-15.000390,-300.967305))<.001)
})

test('the edge of the sixteenth responds to power and preserves a continuous finish',()=>{
  const r=new Round(16)
  let last
  const counts=new Set()
  for(let i=-32;i<=32;i++){
    const b=simulate(r.origin,r.shot(.98+i*.00025),r.course)
    assert.equal(b.phase,'rest')
    assert.equal(b.lie,'Rough')
    if(last)assert.ok(last.position.distanceTo(b.position)<.1)
    counts.add(b.bounces)
    last=b
  }
  assert.ok(counts.size>1)
})

test('the downhill chase follows the ground while the three-wood rebounds independently',()=>{
  const r=new Round(),replay=new Replay(r),lens=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [f,x,y] of [
    [34921,320.4,234.1],[34931,321.3,193.1],[34953,320.4,196.6],[34978,320.2,194.2],
    [35005,324.7,126.1],[35023,325.5,174],[35032,321.4,160.7],[35045,317.2,196.1],
    [35053,313.9,190.7],[35063,311.6,214.4],[35078,309.8,217.9],[35092,308.8,218.5],
    [35109,306.9,220.8],[35127,302.5,223.3],[35166,311.9,256.5],[35184,318.7,275.3]
  ]){
    replay.seek(f)
    cameraPose(lens,r)
    const p=r.current.clone().project(lens)
    assert.ok(Math.hypot((1+p.x)*320-x,(1-p.y)*180-y)<1.7,'frame '+f)
    if(f===35005){
      const eye=lens.position.clone()
      r.current.y-=.4
      cameraPose(lens,r)
      assert.ok(lens.position.distanceTo(eye)<1e-8)
      assert.ok(r.current.clone().project(lens).y<p.y-.04)
      r.current.y+=.4
    }
  }
})

test('the chase clears the sixteenth fairway and the near lip on a bunker miss',()=>{
  const lens=new PerspectiveCamera(36,.46,.04,3000),q=new Vector3()
  const stock=new Round(16).loft
  for(const [power,angle,loft] of [
    [.98,0,0],[.91,.052,0],[.88,.091,0],[.93,.052,3],[.885,.035,0],[.85,-.1,0],[1,.02,-3],
    // The near bunker lip previously hid both of these balls.
    [.94,.02,-2-stock],[.965,.05,8-stock]
  ]){
    const r=new Round(16)
    r.aim+=angle
    r.loft+=loft
    r.fire(power)
    r.tick(r.windup+cutTime(r)+DT)
    while(r.state==='flight'){
      cameraPose(lens,r)
      const p=r.current.clone().project(lens)
      assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.83)
      for(let i=1;i<40;i++){
        q.lerpVectors(lens.position,r.current,i/40)
        assert.ok(q.y>r.course.height(q.x,q.z))
      }
      r.tick(8*DT)
    }
  }
})

test('the sixteenth three-wood launches low and climbs through the tee view',()=>{
  const r=new Round(),replay=new Replay(r),lens=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [f,x,y] of [[34761,314,153],[34765,314,134],[34781,319,134],[34821,320,134],[34896,317,116]]){
    replay.seek(f)
    cameraPose(lens,r)
    let top=r.current.clone().project(lens)
    for(const point of r.trail){
      const p=point.clone().project(lens)
      if(p.y>top.y)top=p
    }
    assert.ok(Math.hypot((1+top.x)*320-x,(1-top.y)*180-y)<5,'tracer at '+f)
  }
})

test('a nearly flat skip meets the bank before the next simulation tick',()=>{
  for(const [power,yaw,loft] of [[.997705,0,0],[.72,-.06,-7],[1.025,.038,7]]){
    const r=new Round(16)
    r.aim+=yaw
    r.loft+=loft
    const b=new BallFlight(r.origin,r.shot(power),r.course)
    while(!b.done){
      b.step()
      const p=b.position
      assert.ok(p.y-r.course.height(p.x,p.z)>RADIUS-1e-9)
    }
    assert.ok(b.time<26)
    assert.equal(b.velocity.length(),0)
  }
})

test('the paired traps on the sixteenth slope take a miss on either side of the tongue',()=>{
  const r=new Round(16),c=r.course
  const aim=r.aim
  for(const [power,yaw,x,d] of [[.91,.052,16.48,240.69],[.88,.091,24.48,228.5]]){
    r.aim=aim+yaw
    const b=simulate(r.origin,r.shot(power),c)
    assert.equal(b.lie,'Bunker')
    assert.equal(b.bounces,1)
    near(b.position.x,x,.02)
    near(b.position.z,-d,.02)
    near(b.position.y,c.height(b.position.x,b.position.z)+RADIUS,.0001)
    assert.ok(b.time-b.firstBounce<.16)
    assert.ok(b.position.distanceTo(b.landing)<.05)
  }
  assert.equal(c.surface(22,-236),'Rough')
  assert.equal(c.surface(-26,-240),'Fairway')
  assert.equal(c.surface(36,-326),'Bunker')
  assert.equal(c.surface(36,-331),'Fairway')
  assert.equal(c.surface(35,-337),'Bunker')
})

test('the sixteenth inlet stays outside the playable ground',()=>{
  const c=new Round(16).course
  for(let d=0;d<c.length+64;d+=3){
    for(const side of [-94,-50,0,50,94]){
      const x=c.center(d)+side
      assert.ok(c.shore(x,d)>4&&c.height(x,-d)>c.sea)
    }
  }
  assert.ok(c.out(-118,-475))
  assert.equal(c.surface(-118,-475),'Water')
})

test('the approach guide clears the ball at contact then the live trail starts',()=>{
  const r=new Round(),replay=new Replay(r),lens=new PerspectiveCamera(36,16/9,.04,3000)
  const guide=new Tracer(new Scene())
  for(const [f,show] of [[35385,true],[35386,false],[35389,true],[35004,false],[34975,true]]){
    replay.seek(f)
    cameraPose(lens,r)
    guide.update(r,lens)
    assert.equal(guide.mesh.visible,show,'frame '+f)
  }
})
