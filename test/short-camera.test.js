import test from 'node:test'
import assert from 'node:assert/strict'
import { DirectionalLight, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { cameraPose } from '../src/render/director.js'
import { courseLight } from '../src/render/shadows.js'
import { chipLabels } from '../src/render/first-short-game.js'
import { watchPutt } from '../src/render/putt-reaction.js'

const r=new Round(), replay=new Replay(r)
const camera=new PerspectiveCamera(36,16/9,.04,3000)
function view(frame){
  replay.seek(frame)
  return cameraPose(camera,r)
}
function at(p,x,y,tolerance=2.5){
  const uv=p.clone().project(camera)
  const col=320*(1+uv.x),row=180*(1-uv.y)
  assert.ok(Math.abs(col-x)<=tolerance&&Math.abs(row-y)<=tolerance,
    `frame ${replay.frame} projected ${col},${row} instead of ${x},${y}`)
}

test('the survey rises past the cap and leaves the landing readout up through the return cut',()=>{
  assert.equal(view(1704),true)
  assert.equal(r.scout,false)
  at(r.current,320,315)
  assert.equal(view(1705),true)
  assert.equal(r.scout,true)
  at(r.course.pin,319,198)
  assert.equal(view(1750),false)
  assert.equal(view(1816),false)
  at(r.course.pin,379,144)
  assert.equal(view(1817),true)
  assert.equal(r.scout,false)
  at(r.current,320,316)
  at(r.course.pin,355,204)
  assert.deepEqual(chipLabels(1817),{pinColumn:383,pinRow:37,targetColumn:320,targetRow:213,power:.98,yards:12})
  assert.equal(chipLabels(1818).pinColumn,355)
  assert.equal(chipLabels(1745).yards,8)
  assert.equal(chipLabels(1695).power,.89)
})

test('the moving chip camera follows the physical bounce and roll all the way to the reaction cut',()=>{
  for(const [frame,x,y] of [
    [1917,320.3,208.8],[1940,324,211.4],[1960,322.2,212.8],[1985,323.2,213.2],
    [2015,323.8,213.7],[2040,323.5,215.3],[2070,321.8,217.8],[2100,320.3,220.7],[2123,320,222.8]
  ]){
    assert.equal(view(frame),frame<1948)
    at(r.current,x,y)
  }
  assert.equal(view(2124),true)
})

test('the putt circles the ball until impact, then pans about a stationary eye',()=>{
  for(const frame of [2300,2315,2325,2350,2375,2408]){
    view(frame)
    at(r.origin,320,316.2,.02)
    if(frame===2300)at(r.course.pin,321,259)
    if(frame===2350){
      at(r.course.pin,304,259)
      const sun=new DirectionalLight()
      sun.userData={direction:new Vector3(),chipExposure:{value:1}}
      courseLight(sun,r,null,true)
      at(camera.position.clone().add(sun.userData.direction),512,64)
    }
  }
  const eye=camera.position.clone()
  for(const frame of [2410,2425,2440,2460,2484.99]){
    view(frame)
    assert.ok(eye.distanceTo(camera.position)<1e-9)
  }
  view(2485)
  assert.ok(eye.distanceTo(camera.position)>1)
})

test('the second green turns under the camera as the ball runs down the shelf',()=>{
  const light=new DirectionalLight()
  light.userData={direction:new Vector3()}
  for(const [frame,x,y,angle] of [
    [5100,323,336,-1.29],[5130,324,312,-1.60],[5175,325,285,-2.19],
    [5190,325,285,-2.44],[5220,325,294,-2.76],[5280,322,305,-2.96]
  ]){
    assert.equal(view(frame),false)
    at(r.current,x,y,1.5)
    courseLight(light,r,null,false)
    const center=r.current.clone().project(camera)
    const shadow=r.current.clone().addScaledVector(light.userData.direction,-.1).project(camera)
    const bearing=Math.atan2(180*(center.y-shadow.y),320*(shadow.x-center.x))
    assert.ok(Math.abs(bearing-angle)<.05,`shadow bearing ${bearing} at ${frame}`)
  }
  const c=r.course
  assert.ok(c.green(r.current.x,-r.current.z)<-1)
  assert.ok(Math.abs(c.green(c.turn+3.10,c.length-7.08))<.09)
  assert.ok(Math.abs(c.green(c.turn+2.48,c.length-7.47))<.09)
  view(5040)
  at(r.course.pin,403,56,1)
  view(5055)
  at(r.course.pin,381,26,1)
})

test('the last green read rotates around each ball, then follows both right-side misses',()=>{
  for(const [frame,x] of [[40146,320],[40227,336],[40567,319],[40660,307]]){
    assert.equal(view(frame),true)
    at(r.origin,320,316.2,.025)
    at(r.course.pin,x,frame<40544?241:248,1.5)
  }
  for(const [frame,cx,cy,bx,by] of [
    [40338,316.35,242.03,321.97,241.75],
    [40790,314.91,256.52,318.8,255.7]
  ]){
    assert.equal(view(frame),true)
    at(r.course.pin,cx,cy,1.6)
    at(r.current,bx,by,1.6)
  }
  for(const [frame,x,y] of [[40360,320.4,230.1],[40384,316.7,235.8],
    [40416,316.9,240.8],[40480,319.2,245.4],[40543,320.7,245.8]]){
    assert.equal(view(frame),false)
    at(r.current,x,y,.65)
  }
  assert.equal(view(40884),true)
  at(r.course.pin,320,314,1.3)
})

test('the tee lift passes the retaining wall and stool before crossing the gallery',()=>{
  const rail=new Vector3(-7.11,.053,-11.4)
  const stool=new Vector3(-4.02,.22,-10.6)
  for(const [frame,x,y,u,v] of [[345,50,222,156,216],[350,48,263,153,261],
    [355,44,308,151,311],[358,26,343,138,349]]){
    view(frame)
    assert.ok(r.scout)
    at(rail,x,y,3)
    at(stool,u,v,3)
  }
})

test('the ninth push follows the miss over the crest as the cup passes below the frame',()=>{
  for(const [frame,x,y,cx,cy] of [
    [19767,320,316,315,262],[19841,320,271,316,271],[19930,320,245,320,267],
    [19980,319,231,325,260],[20030,319,233,334,286],[20070,319,239,344,327],
    [20155,320,260]
  ]){
    assert.equal(view(frame),frame<20066)
    at(r.current,x,y,1.5)
    if(cx)at(r.course.pin,cx,cy,1)
    else assert.ok(r.course.pin.clone().project(camera).y< -1)
  }
  // The fall carries the ball east of the cup before it stops.
  assert.ok(r.current.x>r.course.pin.x+.32)
  assert.ok(r.current.z>r.course.pin.z+5)
  const stopEye=camera.position.clone()
  view(20175)
  at(r.course.pin,320,232)
  view(20390)
  at(r.course.pin,326,232)
  at(r.current,320,316)
  view(20489)
  at(r.course.pin,321,247)
  at(r.current,320,251)
  view(20584)
  at(r.course.pin,320,303)
  view(20155)
  assert.ok(camera.position.distanceTo(stopEye)<1e-6)
  at(r.current,320,260)
})

test('the golfer releases the trail hand and turns toward the downhill miss',()=>{
  const up=new Vector3(0,1,0)
  const scale=new Vector3(1,.906,1)
  let previous
  for(let f=19978;f<=20065;f++){
    assert.equal(view(f),true)
    const p=watchPutt(r,f)
    const world=v=>v.clone().multiply(scale).applyAxisAngle(up,p.yaw).add(p.origin)
    const hand=sign=>p.palm(sign,new Vector3())
    const shoe=sign=>{
      const ankle=new Vector3(sign*p.stance,.078,.03)
      p.step(sign,ankle,new Quaternion())
      return world(ankle)
    }
    const lead=hand(1),trail=hand(-1)
    const distance=lead.clone().sub(p.grip)
    const tip=world(p.grip.clone().addScaledVector(p.shaft,p.shaftLength))
    const butt=world(p.grip.clone().addScaledVector(p.shaft,-.12*p.shaftLength))
    const left=shoe(1),right=shoe(-1)
    assert.ok(distance.clone().cross(p.shaft).length()<.013)
    if(previous){
      assert.ok(previous.tip.distanceTo(tip)<.09)
      if(f<=20004||f>20020&&f<=20034)assert.ok(previous.left.distanceTo(left)<1e-6)
      if(f<=20017||f>20038)assert.ok(previous.right.distanceTo(right)<1e-6)
    }
    if(f===20004)at(tip,324,220,4)
    if(f===20016)at(butt,140,315,2)
    if(f===20030){
      const facing=new Vector3(0,0,1).applyQuaternion(p.headQ).applyAxisAngle(up,p.yaw)
      assert.ok(facing.z>.9)
      assert.ok(distance.dot(p.shaft)>.53)
      assert.ok(lead.distanceTo(trail)>.54)
      at(world(lead),158,292,4)
      at(world(trail),270,316,4)
    }
    previous={left,right,tip}
  }
})

test('the fixed seventeenth tripod tracks the first rebound, skips and roll',()=>{
  let eye
  for(const [frame,x,y,pinX,pinY] of [
    [37617,338.3,258.2,475,297],[37620,328.6,214.1,455,268],
    [37635,327.3,170.5,415,256],[37645,328,208,386,253],
    [37650,327.3,242.5,370,252],[37660,323.6,239.5,352,252],
    [37665,323.2,244.8,345,252],[37680,323.3,248.8,327,251]
  ]){
    view(frame)
    eye??=camera.position.clone()
    assert.ok(camera.position.distanceTo(eye)<1e-9)
    at(r.current,x,y,1.8)
    at(r.course.pin,pinX,pinY,4)
  }
})

test('the nine iron keeps the preview, tracer and low flight together on seventeen',async()=>{
  const {Scene}=await import('three')
  const {Tracer}=await import('../src/render/guide.js')
  const tracer=new Tracer(new Scene())
  for(const [frame,x,y] of [[37415,310,20],[37443,316,93],[37512,317,95],[37557,314,70]]){
    view(frame)
    tracer.update(r,camera)
    assert.ok(tracer.mesh.visible)
    let peak=Infinity,col
    for(let i=0;i<=tracer.geo.drawRange.count;i+=6){
      const center=new Vector3().fromArray(tracer.vertices,i)
        .lerp(new Vector3().fromArray(tracer.vertices,i+3),.5)
      const sample=(r.ball?r.trail:r.line)[i/6]
      assert.ok(sample.distanceTo(center)<.00002)
      center.project(camera)
      const row=180*(1-center.y)
      if(row<peak){peak=row;col=320*(1+center.x)}
    }
    assert.ok(Math.abs(peak-y)<4&&Math.abs(col-x)<3,'peak at '+frame)
  }
  for(const [frame,x,y] of [[37605,329,216],[37614,341,262],[37616,346,278]]){
    view(frame)
    at(r.current,x,y,3.5)
  }
  view(37634)
  tracer.update(r,camera)
  assert.equal(r.ball.bounces,1)
  let corner=false
  for(let i=0;i<=tracer.geo.drawRange.count;i+=6){
    const center=new Vector3().fromArray(tracer.vertices,i)
      .lerp(new Vector3().fromArray(tracer.vertices,i+3),.5)
    if(center.distanceTo(r.ball.landing)<.00002)corner=true
  }
  assert.ok(corner)
  view(37662)
  tracer.update(r,camera)
  assert.equal(tracer.mesh.visible,false)
})

test('the live seventeenth keeps its tripod on the ace and the misses to the left',async()=>{
  const {cutTime}=await import('../src/render/director.js')
  const live=new Round(17),eye=new Vector3()
  for(const [aim,loft,power] of [[-.000298171058,live.loft,.98],[-.058,5,1],[-.058,0,.94]]){
    live.load(17)
    live.aim=aim
    live.loft=loft
    live.fire(power)
    live.tick(live.windup+cutTime(live)+1/240)
    let first=true
    const p=new Vector3()
    while(live.state==='flight'){
      cameraPose(camera,live)
      if(first){eye.copy(camera.position);first=false}
      assert.ok(eye.distanceTo(camera.position)<1e-7)
      const q=p.copy(live.current).project(camera)
      assert.ok(Math.max(Math.abs(q.x),Math.abs(q.y))<.78)
      if(live.ball.phase!=='sink'){
        for(let j=1;j<40;j++){
          p.lerpVectors(eye,live.current,j/40)
          assert.ok(p.y>live.course.height(p.x,p.z))
        }
      }
      live.tick(1/60)
    }
    if(power===.98)assert.equal(live.ball.phase,'holed')
  }
})

test('the seventeenth pennant casts a moving shadow across the far slope',async()=>{
  const {Group,MeshStandardMaterial}=await import('three')
  const {PinFlag}=await import('../src/render/flag.js')
  const light=new DirectionalLight()
  light.userData.direction=new Vector3()
  view(37648)
  const c=r.course
  const pole=new PinFlag(new Group(),c,new MeshStandardMaterial())
  let previous
  for(const [frame,x,y] of [[37648,567,215],[37674,518,210]]){
    view(frame)
    courseLight(light,r,null,false)
    pole.update(r.time,true)
    const tip=pole.tip(new Vector3())
    if(previous)assert.ok(tip.distanceTo(previous)>.03)
    previous=tip.clone()
    // Midpoint of the fly projected along the light ray to the actual
    // sloping green. The flag is several metres above its shadow.
    const center=tip.lerp(new Vector3(0,2.275,0),.5).add(c.pin)
    center.y-=.327/2
    const direction=light.userData.direction
    const pos=center.clone()
    for(let i=0;i<20;i++){
      const along=(c.height(pos.x,pos.z)-center.y)/direction.y
      pos.lerp(center.clone().addScaledVector(direction,along),.5)
    }
    assert.ok(Math.abs(c.height(pos.x,pos.z)-pos.y)<.001)
    at(pos,x,y,6)
  }
})

test('the hillside trees stay behind the crane and the back row on seventeen',async()=>{
  const {Group}=await import('three')
  const {headland}=await import('../src/render/peninsula.js')
  const trees=[]
  view(36992)
  headland(new Group(),r.course,trees)
  for(const frame of [36992,37415,37731,38080,38139]){
    view(frame)
    const {x,z}=camera.position
    for(const tree of trees)assert.ok(Math.hypot(tree.x-x,tree.d+z)>.84*tree.w)
  }
})
