import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { BallFlight, DT, RADIUS, simulate } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'
import { cameraPose, cutTime } from '../src/render/director.js'
import { Tracer } from '../src/render/guide.js'
import { fifteenthRope } from '../src/render/gallery.js'

const drive=shots[53]
const near=(a,b,t)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)

test('the fifteenth drive skips high and kicks left across the downhill fairway',()=>{
  const r=new Round(15)
  assert.equal(r.aim,drive.aim)
  assert.equal(r.loft,drive.loft)
  r.fire(1)
  near(cutTime(r)*30+drive.contact,drive.cut,.01)
  const shot=r.shot(),b=new BallFlight(r.origin,shot,r.course)
  near(Math.asin(shot.v.y/shot.v.length())*180/Math.PI,13.14,.02)
  near(b.launchSpeed,82.34,.02)
  near(b.launchLoft*180/Math.PI,14.56,.02)
  near(b.launchYaw*180/Math.PI,1.361,.005)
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
      near(b.landing.x,-.85,.03)
      near(-entry.dot(n),20.89,.07)
      near(b.velocity.dot(n),6.96,.07)
      near(b.velocity.clone().projectOnPlane(n).length()/entry.projectOnPlane(n).length(),.312,.005)
      assert.ok(b.rim.dot(b.velocity)<0)
    }
    const i=b.bounces-1
    peaks[i]=Math.max(peaks[i]??0,h)
  }
  // Distance break at the first impact and the descending and rising
  // ball at the second. Later, smaller hops are inferred from the roll.
  const impacts=b.events.filter(e=>e.type==='bounce')
  near(drive.contact+impacts[0].time*30,32468.39,.24)
  near(drive.contact+impacts[1].time*30,32509.5,.42)
  near(peaks[0],2.36,.02)
  near(peaks[1],.566,.02)
  for(let i=1;i<peaks.length;i++)assert.ok(peaks[i]<peaks[i-1])
  assert.equal(b.phase,'rest')
  near(b.apex,35.08,.03)
  near(b.distance-b.carry,31.96,.04)
  r.tick(45)
  assert.ok(b.position.distanceTo(new Vector3(-8.205351,-8.547828,-312.92059))<.001)
  assert.ok(b.position.distanceTo(r.current)<1e-8)
  r.advance()
  assert.equal(r.type,'Pitch')
  near(r.target,56,.5)
})

test('the last small skip on fifteen does not add an extra tick to the rollout',()=>{
  const r=new Round(15)
  let last
  for(let i=-12;i<=12;i++){
    const b=simulate(r.origin,r.shot(.9927+i*.00005),r.course)
    assert.equal(b.phase,'rest')
    assert.equal(b.lie,'Fairway')
    if(last){
      assert.ok(last.position.distanceTo(b.position)<.014)
      near(last.carry,b.carry,.014)
    }
    last=b
  }
})

test('the tee tracer and reverse pan on fifteen follow the measured arc',()=>{
  const r=new Round(),replay=new Replay(r),lens=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [f,x,y] of [
    [32265,321.5,136.5],[32295,320.5,136.5],[32325,320.5,135.5],
    [32355,321.5,130.5],[32375,322.5,125.5],[32405,323.5,115.5],
    [32413,320.9,179.5],[32433,324.2,181.4],[32468,371.1,321.4],
    [32480,348.8,177.2],[32488,353,155],[32500,354.1,191.2],[32509,350.3,264.1],[32513,347.9,249.9]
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

test('a shifted drive on fifteen can cross in front of the live camera without clipping',()=>{
  const lens=new PerspectiveCamera(36,16/9,.04,3000),p=new Vector3()
  for(const [angle,power] of [[0,1],[-.1,.94],[.085,.88],[.01,.77]]){
    const r=new Round(15)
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

test('the fifteenth ribbon bends at the actual landing and fades on descent',()=>{
  const r=new Round(),replay=new Replay(r),lens=new PerspectiveCamera(36,16/9,.04,3000)
  const tracer=new Tracer(new Scene())
  function ribbon(frame){
    replay.seek(frame)
    cameraPose(lens,r)
    tracer.update(r,lens)
    if(!tracer.mesh.visible)return []
    return Array.from({length:tracer.geo.drawRange.count/6+1},(_,j)=>{
      const p=new Vector3().fromArray(tracer.vertices,6*j)
      p.lerp(new Vector3().fromArray(tracer.vertices,6*j+3),.5)
      return {p,alpha:tracer.colors[8*j+3]}
    })
  }
  const forecast=ribbon(32218).filter(v=>v.alpha>.08).map(v=>v.p.project(lens))
  near(Math.min(...forecast.map(u=>(1-u.y)*180)),94,3)
  assert.ok(ribbon(32453).every(v=>v.alpha<.04))
  for(const f of [32478,32488,32497]){
    const strip=ribbon(f)
    assert.ok(strip.at(-1).p.distanceTo(r.current)<.00004)
    assert.ok(strip.at(-1).alpha>.4)
    const mark=strip.find(v=>v.p.distanceTo(r.ball.landing)<.00004)
    assert.ok(mark&&mark.alpha>.2)
  }
  assert.equal(ribbon(32510).length,0)
  assert.equal(ribbon(32951).length,0)
  tracer.geo.dispose()
  tracer.mesh.material.dispose()
})

test('the three fairway rows on fifteen follow the outside lip of the traps',()=>{
  const c=new Round(15).course
  for(let i=0;i<124;i++){
    const d=218.4+.665*i
    let previous
    for(let row=0;row<3;row++){
      const x=fifteenthRope(c,d,row)
      if(row)assert.ok(previous-x-.18>.57)
      for(const edge of [x,x-.18]){
        assert.ok(c.sand(edge,d)>=1,'sand at '+edge+', '+d)
        assert.ok(c.center(d)-edge>c.width(d))
      }
      previous=x
    }
  }
})
