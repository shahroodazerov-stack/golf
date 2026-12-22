import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { BallFlight, DT, RADIUS, simulate } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'
import { cameraPose, cutTime } from '../src/render/director.js'
import { bluffGrass } from '../src/render/coast.js'

const drive=shots[34]
const near=(a,b,t)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)

test('the tenth fades over the bank, then releases towards the ocean',()=>{
  const r=new Round(10)
  assert.equal(r.aim,drive.aim)
  assert.equal(r.loft,drive.loft)
  r.fire(1.07)
  near(cutTime(r)*30+drive.contact,drive.cut,.001)
  const shot=r.shot(),b=new BallFlight(r.origin,shot,r.course)
  near(Math.asin(shot.v.y/shot.v.length())*180/Math.PI,8.68,.02)
  near(b.launchSpeed,80.29,.02)
  near(b.launchLoft*180/Math.PI,10.20,.02)
  near(b.launchYaw*180/Math.PI,-1.333,.005)
  near(b.spin*30/Math.PI,2396,1)
  const peaks=[]
  while(!b.done){
    const entry=b.bounces?null:b.velocity.clone()
    b.step()
    const p=b.position,h=p.y-r.course.height(p.x,p.z)-RADIUS
    assert.ok(h> -1e-8)
    if(!b.bounces)continue
    if(entry){
      const n=r.course.normal(b.landing.x,b.landing.z)
      near(-entry.dot(n),13.32,.07)
      near(b.velocity.dot(n),6.70,.07)
      near(b.velocity.clone().projectOnPlane(n).length()/entry.projectOnPlane(n).length(),.329,.005)
      assert.ok(b.rim.dot(b.velocity)<0)
    }
    const i=b.bounces-1
    peaks[i]=Math.max(peaks[i]??0,h)
  }
  // The change in the yardage rate locates the first strike. Further
  // impacts are estimates from the pan, especially after the seventh
  // when the dark ball is lost against the grass for several frames.
  const frames=b.events.filter(e=>e.type==='bounce').map(e=>e.time*30+drive.contact)
  near(frames[0],21579.47,.37)
  for(const [i,f] of [21622,21645,21662,21679,21694,21708].entries())near(frames[i+1],f,1.6)
  for(const [i,h] of [2.261,.758,.484,.385,.331,.288,.257].entries())near(peaks[i],h,.014)
  for(let i=1;i<peaks.length;i++)assert.ok(peaks[i]<peaks[i-1])
  assert.equal(b.phase,'rest')
  near(b.apex,22.52,.05)
  assert.equal(b.lie,'Fairway')
  assert.ok(b.position.distanceTo(r.predicted.position)<1e-8)
  assert.ok(b.position.distanceTo(new Vector3(-15.543943,-9.08215,-316.108048))<.001)
})

test('the tenth tracer and the release stay in frame after the reverse cut',()=>{
  const r=new Round(),replay=new Replay(r),lens=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [f,x,y] of [
    [21381,310.3,136.9],[21399,318.8,136.9],[21410,320.3,136.9],
    [21455,321.1,139.7],[21493,320,148.7],[21521,320,159.7],
    [21805,308.7,259.2],[21816,310.3,259.7],[21830,312.8,259.1],
    [21851,316.1,257.7],[21872,318.9,256.9],[21892,319.6,256.5]
  ]){
    replay.seek(f)
    cameraPose(lens,r)
    const p=r.current.clone().project(lens)
    assert.ok(Math.hypot((1+p.x)*320-x,(1-p.y)*180-y)<1.8,'frame '+f)
  }
})

test('nearby drives reach the bank continuously and shorter ones settle on the hill',()=>{
  const r=new Round(10)
  let last
  for(let i=-12;i<=12;i++){
    const b=simulate(r.origin,r.shot(1.07+i*.0001),r.course)
    assert.equal(b.lie,'Fairway')
    if(last){
      assert.ok(last.position.distanceTo(b.position)<.12)
      near(last.carry,b.carry,.035)
    }
    last=b
  }
  const lens=new PerspectiveCamera(36,.56,.04,3000),sight=new Vector3()
  for(const [power,angle,loft] of [[1.07,0,0],[1,0,0],[.91,-.06,0],[.8,-.035,0],[.93,-.025,-3]]){
    const live=new Round(10)
    live.aim+=angle
    live.loft+=loft
    live.fire(power)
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

test('the tenth cut turns between the drive and the cliff without grass through the stance',()=>{
  const r=new Round(10)
  const c=r.course
  const {position:p}=simulate(r.origin,r.shot(1.07),c)
  assert.equal(c.surface(p.x,p.z),'Fairway')
  assert.equal(c.surface(p.x,p.z-2.2),'Light Rough')
  assert.equal(c.surface(p.x,p.z-4.6),'Rough')
  assert.ok(c.shore(p.x,-p.z)>7)
  const scene=new Scene()
  bluffGrass(scene,c)
  let edge=Infinity,verge=false
  for(const grass of scene.children){
    const {root,bend}=grass.geometry.attributes
    // The foot of each stalk, its breadth and how far it leans.
    for(let i=0;i<root.count;i++)for(const [side,tip] of [[-1,0],[1,0],[1,1]]){
      const x=root.getX(i)+side*bend.getX(i)+tip*bend.getZ(i),d=-root.getZ(i)-side*bend.getY(i)-tip*bend.getW(i)
      if(d<285||d>339)continue
      const cut=c.cut(x,d)
      edge=Math.min(edge,cut)
      if(d>317&&d<325&&cut<2.1)verge=true
    }
  }
  assert.ok(verge)
  assert.ok(edge>0,'blades on the fairway at '+edge+' m from the cut')
})
