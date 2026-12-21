import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { BallFlight, DT, RADIUS, YARD } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'
import { cameraPose, cutTime } from '../src/render/director.js'

const near=(a,b,t)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)
const drives=[
  {
    hole:3,shot:shots[10],speed:65,rpm:3749,
    incidence:17.61,exit:6.61,retained:.297,
    hits:[6852.9,6891.8,6910.5,6924.3,6935.8,6946.2,6953.9],
    peaks:[2.11,.48,.27,.19,.14,.086],end:[-30.91837,2.54704,-250.46114],
    start:6805,yards:[205,210,214,218,222,226,231,235,239,243,246,247,249,
      250,251,252,253,254,255,257,258,259,260,261,262,263,264,265,266,267,
      267,268,269,270,271,271,272,272,273,273,274,274,274,275,275,275,275,
      276,276,276,276,276,276,276,276],
    centres:[[6801,319,182],[6820,319,187],[6830,319,192],[6841,318,203],
      [6910,322.3,213],[6924,323.5,218],[6946,325.6,226.5],[6970,328.7,238.2],
      [6995,328.9,248.7],[7020,326.9,254.4],[7060,321.7,255.9]]
  },{
    hole:4,shot:shots[13],speed:76.61,rpm:2290,
    incidence:18.02,exit:6.1,retained:.364,
    hits:[9034.8,9070.7],peaks:[1.81,.42,.27],
    end:[14.86176,-3.73926,-278.65603],
    start:8990,yards:[244,248,252,256,260,264,268,272,275,279,280,281,283,
      284,285,286,288,289,290,291,292,293,294,295,296,297,298,298,299,300,
      301,301,302,302,303,303,304,304,304,304,304,305,305,305,305,305,305,305],
    centres:[[8988,320.5,181],[8993,322,182],[9005,323.5,185],[9014,324,192],
      [9170,323.2,251.5],[9180,321.1,252.5],[9200,319.5,255.2]]
  }
]

// First contacts are inferred from the tracer and change in pan rate.
// The later skips of the fourth drive are largely hidden by grass.
for(const d of drives)test('a live drive on '+d.hole+' carries spin into successively shorter hops',()=>{
  const r=new Round(d.hole)
  assert.equal(r.aim,d.shot.aim)
  assert.equal(r.loft,d.shot.loft)
  assert.equal(r.club.index,d.shot.club)
  const b=new BallFlight(r.origin,r.shot(d.shot.power),r.course)
  near(b.velocity.length(),d.speed,.05)
  near(30*b.spin/Math.PI,d.rpm,1)
  const peaks=[],incoming=new Vector3()
  while(!b.done){
    const count=b.bounces
    if(!count)incoming.copy(b.velocity)
    b.step()
    if(!count&&b.bounces){
      const p=b.landing,n=r.course.normal(p.x,p.z)
      near(-incoming.dot(n),d.incidence,.05)
      near(b.velocity.dot(n),d.exit,.05)
      near(b.velocity.clone().projectOnPlane(n).length()/incoming.projectOnPlane(n).length(),d.retained,.005)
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
  d.hits.forEach((f,i)=>near(d.shot.contact+30*hits[i].time,f,.35))
  d.peaks.forEach((h,i)=>near(peaks[i],h,.02))
  for(let i=1;i<peaks.length;i++)assert.ok(peaks[i]<peaks[i-1])
  assert.equal(b.phase,'rest')
  assert.equal(b.lie,'Fairway')
  assert.ok(b.position.distanceTo(new Vector3(...d.end))<.002)
})

test('the third and fourth tripods track the descent and preserve the counter through the roll',()=>{
  const r=new Round(),replay=new Replay(r),lens=new PerspectiveCamera(36,16/9,.04,3000)
  for(const d of drives){
    let sum=0,eye
    for(const [i,yards] of d.yards.entries()){
      replay.seek(d.start+i*5)
      cameraPose(lens,r)
      eye??=lens.position.clone()
      assert.ok(eye.distanceTo(lens.position)<1e-6)
      sum+=Math.abs(r.ball.distance/YARD-yards)
    }
    assert.ok(sum/d.yards.length<.29)
    assert.ok(eye.y>r.course.height(eye.x,eye.z)+1.45)
    for(const [frame,x,y] of d.centres){
      replay.seek(frame)
      cameraPose(lens,r)
      const p=r.current.clone().project(lens)
      assert.ok(Math.hypot(320*(1+p.x)-x,180*(1-p.y)-y)<3.2,'frame '+frame)
    }
  }
})

test('live reverse views keep off-line shots visible over the shoulders and bunker lips',()=>{
  const q=new Vector3()
  for(const [hole,power,aim,loft] of [[3,.98,0,0],[3,.84,.04,4],[3,1,.04,4],
    [4,1,0,0],[4,.65,-.08,0],[4,1,.09,0]]){
    const lens=new PerspectiveCamera(36,9/19.5,.04,3000)
    const r=new Round(hole)
    r.aim+=aim
    r.loft+=loft
    r.fire(power)
    r.tick(r.windup+cutTime(r)+DT)
    let eye,low=Infinity,high=-Infinity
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
    if(!aim)assert.ok(high-low>.2)
  }
})

test('the third scout sees the inner bunker and the chain beyond first contact',()=>{
  const r=new Round(3),replay=new Replay(r),lens=new PerspectiveCamera(36,16/9,.04,3000)
  replay.seek(6588)
  assert.equal(cameraPose(lens,r),false)
  const c=r.course
  for(const [x,d,u,v] of [[-19,203,298,344],[-47,289,231,96],[-16,260,354,143],[4,255,468,152]]){
    const height=c.height(x,-d)
    assert.equal(c.surface(x,-d),'Bunker')
    assert.ok(c.sand(x,d)<-2)
    const p=new Vector3(x,height,-d).project(lens)
    near(320*(1+p.x),u,4)
    near(180*(1-p.y),v,4)
  }
  for(const [x,d] of [[-19,222],[-31,250],[-26,241]]){
    assert.equal(c.surface(x,-d),'Fairway')
  }
  for(let d=194;d<300;d+=.5){
    assert.ok(c.sand(c.path(d),d)>c.pathRadius(d)+1)
  }
})

test('a short third-hole iron can plug in the inside trap before the stock carry',()=>{
  const r=new Round(3)
  r.fire(.92)
  const b=r.predicted
  assert.equal(b.phase,'rest')
  assert.equal(b.lie,'Bunker')
  assert.equal(b.bounces,1)
  assert.ok(b.position.distanceTo(b.landing)<.01)
  const lens=new PerspectiveCamera(36,16/9,.04,3000)
  r.tick(r.windup+b.firstBounce+DT)
  assert.equal(cameraPose(lens,r),false)
  const p=r.current.clone().project(lens)
  assert.ok(Math.abs(p.x)<.8&&Math.abs(p.y)<.8)
})
