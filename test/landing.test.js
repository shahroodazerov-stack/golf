import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { cameraPose, openingSurvey } from '../src/render/director.js'

test('first fairway chase keeps the near lip and far oak on their filmed tracks',()=>{
  const r=new Round(),camera=new PerspectiveCamera(36,16/9,.04,3000)
  const c=r.course
  const point=(x,d)=>new Vector3(x,c.height(x,-d),-d)
  const oak=point(-5.5,261.1)
  const near=[]
  // Sample the field that also determines the ball's bunker lie.
  for(let d=225;d<241;d+=.08)for(let x=-6;x<5;x+=.08){
    if(Math.abs(c.sand(x,d))<.055)near.push(point(x,d))
  }
  const pixel=p=>{
    const v=p.clone().project(camera)
    return [320*(1+v.x),180*(1-v.y)]
  }
  r.fire()
  let last=473
  // Frame, rightmost sand pixel, and oak base when it comes back in view.
  for(const [f,x,y,u,v] of [
    [659,286,159],[680,265,83],[690,254,63],[700,240,31],
    [738,166,77,156,39],[750,138,105,142,72],[765,93,115,123,82],
    [770,75,117,116,81],[780,34,119,99,81],
    [800,null,null,63,81],[820,null,null,29,79],[840,null,null,4,78]
  ]){
    r.tick((f-last)/30)
    last=f
    assert.equal(cameraPose(camera,r),false)
    if(x!==null){
      const [a,b]=near.map(pixel).reduce((p,q)=>p[0]>q[0]?p:q)
      assert.ok(Math.hypot(a-x,b-y)<10,'sand lip at '+f)
    }
    if(u!==undefined){
      const [a,b]=pixel(oak)
      assert.ok(Math.hypot(a-u,b-v)<6,'oak at '+f)
    }
    assert.ok(camera.position.y>c.height(camera.position.x,camera.position.z)+.8)
  }
  assert.equal(c.surface(13.5,-271),'Bunker')
  assert.equal(c.surface(9.86,-231.42),'Fairway')
})

test('the opening survey lifts above the ropes, tracks the sand and cuts back on 450',()=>{
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  const c=r.course,lip=[]
  for(let d=225;d<241;d+=.12)for(let x=-6;x<5;x+=.12){
    if(Math.abs(c.sand(x,d))<.084)lip.push(new Vector3(x,c.height(x,-d),-d))
  }
  const pixel=p=>{
    const q=p.clone().project(camera)
    return [320*(1+q.x),180*(1-q.y)]
  }
  // Right edge of the first bunker, top of the target arrow.
  const stations=new Map([
    [375,[306,206,195]],[383,[303,205,196]],[390,[296,210,206]],
    [397,[288,217,224]],[404,[277,213,240]],[409,[272,189,233]],
    [414,[271,172,216]],[420,[272,167,214]],[430,[273,162,215]],
    [440,[281,155,215]],[448,[283,153,214]]
  ])
  for(let f=342;f<=451;f++){
    if(f===342)replay.seek(f)
    else replay.tick(1/30)
    assert.equal(r.scout,f>=343&&f<451)
    cameraPose(camera,r)
    assert.ok(camera.position.y>c.height(camera.position.x,camera.position.z)+1)
    if(f===449)assert.ok(camera.position.z< -170)
    if(f===450)assert.ok(camera.position.z>4)
    const measured=stations.get(f)
    if(!measured)continue
    const [x,y]=lip.map(pixel).reduce((a,b)=>a[0]>b[0]?a:b)
    assert.ok(Math.hypot(x-measured[0],y-measured[1])<9,'lip at '+f+' '+[x,y])
    assert.ok(Math.abs(openingSurvey(f)[6]-measured[2])<3,'aim at '+f)
  }
  assert.equal(c.surface(-13,-186),'Fairway')
  assert.equal(c.surface(c.path(113),-113),'Path')
})

test('the checking wedge keeps its tracer in shot and rolls back to the chip lie',()=>{
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  replay.seek(1319)
  const predicted=r.predicted.position.clone()
  const tip=new Map([
    [1321,[305,182]],[1323,[298,111]],[1330,[295,32]],[1350,[316,43]],
    [1370,[321,50]],[1390,[324,56]],[1420,[321,74]],[1440,[321,93]],[1468,[321,119]]
  ])
  const yards=[16,28,38,46,53,59,65,71,77,82,88,94,101,101,101,101,100,100,99,99,98,98]
  for(let f=1320;f<=1650;f++){
    replay.tick(1/30)
    if(tip.has(f)){
      assert.equal(cameraPose(camera,r),true)
      const p=r.current.clone().project(camera)
      const [x,y]=tip.get(f)
      assert.ok(Math.hypot(320*(1+p.x)-x,180*(1-p.y)-y)<9,'tracer at '+f)
    }
    const index=(f-1335)/15
    if(index>=0&&Number.isInteger(index)){
      assert.ok(Math.abs(r.ball.distance/.9144-yards[index])<.7,'distance at '+f)
    }
  }
  assert.ok(Math.abs(1319.25+30*r.ball.firstBounce-1516.375)<.25)
  assert.ok(r.ball.apex>26&&r.ball.apex<28)
  assert.ok(r.ball.carry-r.ball.distance>2.5)
  assert.ok(r.current.distanceTo(predicted)<1e-6)
  assert.equal(r.course.surface(r.current.x,r.current.z),'Fairway')
})
