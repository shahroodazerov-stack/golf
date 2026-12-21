import test from 'node:test'
import assert from 'node:assert/strict'
import { DirectionalLight, PerspectiveCamera, Scene, Vector3 } from 'three'
import { BallFlight, DT, RADIUS, YARD } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'
import { cameraPose, cutTime } from '../src/render/director.js'
import { Tracer } from '../src/render/guide.js'
import { courseLight } from '../src/render/shadows.js'

const drive=shots[4]
const camera=()=>new PerspectiveCamera(36,16/9,.04,3000)
const near=(a,b,t)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)

test('the second drive releases uphill after the long first hop and loses height on every skip',()=>{
  const r=new Round(2)
  assert.equal(r.aim,drive.aim)
  assert.equal(r.loft,drive.loft)
  const b=new BallFlight(r.origin,r.shot(),r.course)
  const peaks=[]
  const incoming=new Vector3()
  while(!b.done){
    const before=b.bounces
    if(!before)incoming.copy(b.velocity)
    b.step()
    if(!before&&b.bounces){
      const p=b.landing,n=r.course.normal(p.x,p.z)
      near(-incoming.dot(n),17.25,.05)
      near(b.velocity.dot(n),6.69,.05)
      near(b.velocity.clone().projectOnPlane(n).length()/incoming.projectOnPlane(n).length(),.347,.005)
      assert.ok(b.rim.dot(b.velocity)<0)
    }
    if(b.bounces){
      const p=b.position
      const h=p.y-r.course.height(p.x,p.z)-RADIUS
      assert.ok(h>=-1e-8)
      peaks[b.bounces-1]=Math.max(h,peaks[b.bounces-1]??0)
    }
  }
  const hits=b.events.filter(e=>e.type==='bounce')
  // These two changes of direction are inferred from the tracer and
  // camera motion. The shorter contacts disappear in compression.
  near(drive.contact+30*hits[0].time,3380.6,.35)
  near(drive.contact+30*hits[1].time,3420,.5)
  near(peaks[0],2.16,.02)
  near(peaks[1],.53,.02)
  for(let i=1;i<peaks.length;i++)assert.ok(peaks[i]<peaks[i-1])
  assert.equal(b.phase,'rest')
  assert.equal(b.lie,'Fairway')
  near(b.distance/YARD,317.29,.02)
  assert.ok(b.position.distanceTo(r.predicted.position)<1e-8)
  assert.ok(b.position.distanceTo(new Vector3(-16.25113,-3.52674,-289.67498))<.003)
})

test('the reverse tracer stays at first contact and the yardage follows the recorded release',()=>{
  const r=new Round(),replay=new Replay(r),lens=camera(),tracer=new Tracer(new Scene())
  const yardages=[286,288,289,291,292,293,295,296,297,298,299,300,302,
    303,304,305,306,307,308,309,310,310,311,312,313,313,314,
    314,315,315,316,316,316,316,317,317,317,317,317]
  let sum=0,eye
  for(const [i,yards] of yardages.entries()){
    const frame=3380+5*i
    replay.seek(frame)
    cameraPose(lens,r)
    eye??=lens.position.clone()
    assert.ok(eye.distanceTo(lens.position)<1e-8)
    sum+=Math.abs(r.ball.distance/YARD-yards)
    tracer.update(r,lens)
    assert.equal(tracer.mesh.visible,frame<3435)
    if(frame>=3385&&frame<=3425){
      const offset=tracer.geo.drawRange.count
      const p=new Vector3().fromArray(tracer.vertices,offset)
      p.lerp(new Vector3().fromArray(tracer.vertices,offset+3),.5)
      assert.ok(p.distanceTo(r.ball.landing)<.00005)
    }
  }
  assert.ok(sum/yardages.length<.32)
  for(const [frame,x,y] of [[3336,320.4,182.5],[3354,320.4,187],[3371,320.4,204.5],
    [3385,320.7,204],[3405,325,200],[3425,331.4,198],
    [3504,311,243.5],[3520,311,249.5],[3540,314,253],[3580,320.4,254.7]]){
    replay.seek(frame)
    cameraPose(lens,r)
    const point=frame>=3385&&frame<=3425?r.ball.landing:r.current
    const p=point.clone().project(lens)
    assert.ok(Math.hypot(320*(1+p.x)-x,180*(1-p.y)-y)<2.7,'frame '+frame)
  }
})

test('the live reverse camera sees the entire release, including the far side of a ridge',()=>{
  const lens=camera(),tracer=new Tracer(new Scene())
  for(const [power,offset,loft] of [[1,0,0],[.92,.04,-4],[.78,.09,4],[.875,.115,0],[1.075,-.045,-4]]){
    const r=new Round(2)
    r.aim+=offset
    r.loft+=loft
    r.fire(power)
    cameraPose(lens,r)
    tracer.update(r,lens)
    assert.ok(tracer.mesh.visible)
    r.tick(r.windup+cutTime(r)+DT)
    let eye,low=Infinity,high=-Infinity
    const q=new Vector3()
    while(r.state==='flight'){
      cameraPose(lens,r)
      eye??=lens.position.clone()
      assert.ok(eye.distanceTo(lens.position)<1e-8)
      const p=r.current.clone().project(lens)
      assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.8)
      if(r.ball.bounces===1){
        low=Math.min(low,p.y)
        high=Math.max(high,p.y)
      }
      for(let j=1;j<30;j++){
        q.lerpVectors(eye,r.current,j/30)
        assert.ok(q.y>r.course.height(q.x,q.z))
      }
      r.tick(8*DT)
    }
    if(!offset)assert.ok(high-low>.23)
  }
})

test('a live drive can plug in the three inner bunkers and in the trap across the fairway',()=>{
  const r=new Round(2)
  for(const [station,aim,power] of [[258,-.03153,.988],[270,-.02082,1.026],[282,-.02342,1.064],[268,-.14956,1.028]]){
    r.aim=aim
    const b=new BallFlight(r.origin,r.shot(power),r.course)
    while(!b.done)b.step()
    near(-b.landing.z,station,.75)
    assert.equal(b.phase,'rest')
    assert.equal(b.lie,'Bunker')
    assert.equal(b.bounces,1)
    assert.ok(b.position.distanceTo(b.landing)<.005)
  }
})

test('the sun crosses above the second fairway and resets for the approach',()=>{
  const r=new Round(),replay=new Replay(r),lens=camera(),light=new DirectionalLight()
  const onBank={value:false}
  light.userData={direction:new Vector3(),veil:{uniforms:{onBank}}}
  for(const [frame,x,y] of [[3140],[3377,461,110],[3397,470,64],[3635],[4140],[5070],[3397,470,64],[3140]]){
    replay.seek(frame)
    const player=cameraPose(lens,r)
    const visible=x!==undefined
    assert.equal(courseLight(light,r,null,player),visible)
    assert.equal(onBank.value,visible)
    assert.equal(light.userData.veil.depthTest,visible)
    if(visible){
      const p=light.userData.direction.clone().add(lens.position).project(lens)
      near(320*(1+p.x),x,2)
      near(180*(1-p.y),y,2)
    }
    if(frame===3140)assert.ok(light.userData.direction.distanceTo(r.course.sun)<1e-6)
  }
})

test('the second fairway traps and grass gaps line up from both ends of the pan',()=>{
  const r=new Round(),replay=new Replay(r),lens=camera()
  for(const [frame,marks] of [
    [3397,[[62,205,'Bunker'],[137,203,'Rough'],[317,200,'Fairway']]],
    [3550,[[187,211,'Rough'],[304,210,'Bunker'],[317,257,'Fairway'],[414,183,'Bunker']]]
  ]){
    replay.seek(frame)
    cameraPose(lens,r)
    for(const [x,y,surface] of marks){
      const p=lens.position.clone()
      const ray=new Vector3(x/320-1,1-y/180,.1).unproject(lens).sub(p).normalize()
      for(let i=0;i<3000&&p.y>r.course.height(p.x,p.z);i++)p.addScaledVector(ray,.02)
      assert.ok(p.y<=r.course.height(p.x,p.z))
      assert.equal(r.course.surface(p.x,p.z),surface,'frame '+frame+' near '+x+','+y)
    }
  }
})
