import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { BallFlight, DT, RADIUS, simulate } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'
import { cameraPose, cutTime } from '../src/render/director.js'
import { Tracer } from '../src/render/guide.js'

const drive=shots[19]
const camera=()=>new PerspectiveCamera(36,16/9,.04,3000)
const near=(a,b,t)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)

test('the sixth drive compresses the bank then skips across it with forward roll',()=>{
  const r=new Round(6)
  r.aim=drive.aim
  r.fire(drive.power)
  const b=new BallFlight(r.origin,r.shot(),r.course)
  const peak=[]
  let incoming
  while(!b.done){
    if(!b.bounces)incoming=b.velocity.clone()
    const previous=b.bounces
    b.step()
    if(b.bounces>0){
      const p=b.position
      const clearance=p.y-r.course.height(p.x,p.z)-RADIUS
      assert.ok(clearance>=-1e-8)
      peak[b.bounces-1]=Math.max(peak[b.bounces-1]??0,clearance)
    }
    if(b.bounces===1&&!previous){
      const p=b.landing,n=r.course.normal(p.x,p.z)
      assert.ok(-incoming.dot(n)>19)
      near(b.velocity.dot(n),7.37,.05)
      near(b.velocity.clone().projectOnPlane(n).length()/incoming.projectOnPlane(n).length(),.314,.005)
      assert.ok(b.rim.dot(b.velocity)<0)
      assert.ok(b.spin>330&&b.spin<390)
    }
  }
  const impacts=b.events.filter(e=>e.type==='bounce')
  // The first five contact times are measured from the panning shot.
  // The sixth is less certain as the ball shrinks to about one pixel.
  for(const [i,f] of [12295,12337.5,12359,12376,12390,12402.5].entries()){
    near(drive.contact+30*impacts[i].time,f,i===5?.9:.5)
  }
  for(const [i,h] of [2.55,.66,.4,.28,.22,.14].entries())near(peak[i],h,.02)
  for(let i=1;i<peak.length;i++)assert.ok(peak[i]<peak[i-1])
  assert.equal(b.phase,'rest')
  assert.equal(b.lie,'Fairway')
  assert.ok(b.position.distanceTo(r.predicted.position)<1e-8)
  assert.ok(b.position.distanceTo(new Vector3(25.65258,-5.18375,-307.16301))<.005)
})

test('small changes through the filmed strike no longer buy a whole tick of carry',()=>{
  const r=new Round(6)
  r.aim=drive.aim
  let prev
  for(let i=-40;i<=40;i++){
    const b=simulate(r.origin,r.shot(drive.power+i*.00005),r.course)
    if(prev){
      assert.ok(b.firstBounce>prev.firstBounce)
      assert.ok(b.distance>prev.distance)
      near(b.carry,prev.carry,.02)
      near(b.distance,prev.distance,.02)
    }
    prev=b
  }
})

test('the fixed tripod follows the drive through the airborne crest and the shorter skips',()=>{
  const r=new Round(),replay=new Replay(r),lens=camera(),tracer=new Tracer(new Scene())
  let eye
  for(const [f,x,y] of [
    [12295,375.6,324.6],[12300,344.5,224.9],[12310,353.1,152.4],[12315,360.5,135.3],
    [12323,371.2,148.4],[12330,372.1,205.8],[12337,364.2,288.7],[12338,359.9,289.4],
    [12350,348.9,238.3],[12359,339.8,255],[12369,334.2,230],[12376,330.7,236.8],
    [12384,328.7,223.3],[12390,327.5,227.4],[12402,325.6,221]
  ]){
    replay.seek(f)
    cameraPose(lens,r)
    eye??=lens.position.clone()
    assert.ok(lens.position.distanceTo(eye)<1e-8)
    const p=r.current.clone().project(lens)
    assert.ok(Math.hypot(320*(1+p.x)-x,180*(1-p.y)-y)<1.75,'frame '+f)
    tracer.update(r,lens)
    if(f===12300){
      assert.ok(r.trail.some(p=>p.distanceTo(r.ball.landing)<1e-8))
      assert.ok(tracer.mesh.visible)
      const offset=tracer.geo.drawRange.count
      const tip=new Vector3().fromArray(tracer.vertices,offset)
      tip.lerp(new Vector3().fromArray(tracer.vertices,offset+3),.5)
      assert.ok(tip.distanceTo(r.current)<.00005)
    }
    if(f>=12330)assert.equal(tracer.mesh.visible,false)
  }
})

test('the live bank camera leaves room to see the arc at different powers and bearings',()=>{
  const lens=camera()
  for(const [power,offset] of [[.92,-.045],[.92,0],[1,0],[1.075,.036]]){
    const r=new Round(6)
    r.aim+=offset
    r.fire(power)
    r.tick(r.windup+cutTime(r))
    let low=Infinity,high=-Infinity,eye
    while(r.state==='flight'){
      cameraPose(lens,r)
      eye??=lens.position.clone()
      assert.ok(eye.distanceTo(lens.position)<1e-8)
      const p=r.current.clone().project(lens)
      assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.85)
      if(r.ball.bounces===1){
        low=Math.min(low,p.y)
        high=Math.max(high,p.y)
      }
      const q=new Vector3()
      for(let i=1;i<20;i++){
        q.lerpVectors(lens.position,r.current,i/20)
        assert.ok(q.y>r.course.height(q.x,q.z))
      }
      r.tick(16*DT)
    }
    assert.ok(high-low>.55)
  }
})

test('the five hillside bunkers and grass gaps line up behind the release',()=>{
  const r=new Round(),replay=new Replay(r),lens=camera()
  for(const [frame,regions] of [
    [12295,[[300,251,'Bunker'],[447,241,'Rough']]],
    [12315,[[245,195,'Rough'],[370,183,'Bunker'],[557,220,'Bunker']]],
    [12337,[[177,146,'Bunker'],[185,174,'Rough'],[333,181,'Bunker'],
      [389,168,'Rough'],[429,160,'Bunker'],[475,187,'Bunker'],[406,285,'Fairway']]],
    [12360,[[251,173,'Bunker'],[253,188,'Bunker'],[299,196,'Rough']]]
  ]){
    replay.seek(frame)
    cameraPose(lens,r)
    for(const [x,y,surface] of regions){
      // March a ray through sample pixels from the 640 × 360 recording.
      const p=lens.position.clone()
      const ray=new Vector3(x/320-1,1-y/180,.1).unproject(lens).sub(p).normalize()
      for(let i=0;i<3000&&p.y>r.course.height(p.x,p.z);i++)p.addScaledVector(ray,.02)
      assert.ok(p.y<=r.course.height(p.x,p.z))
      assert.equal(r.course.surface(p.x,p.z),surface,'frame '+frame+' near '+x+','+y)
    }
  }
})

test('live drives can plug in all five traps on the sixth bank',()=>{
  const r=new Round(6)
  for(const [power,aim,station] of [
    [.82,-.013,249],[.94,.009,276],[.99,.008,284],[1,.029,287],[1.05,.024,295]
  ]){
    r.aim=aim
    const b=simulate(r.origin,r.shot(power),r.course)
    near(-b.landing.z,station,.6)
    assert.equal(b.lie,'Bunker')
    assert.equal(b.phase,'rest')
    assert.equal(b.bounces,1)
    assert.ok(b.landing.distanceTo(b.position)<.005)
  }
})
