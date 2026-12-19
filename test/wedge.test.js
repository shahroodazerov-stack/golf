import test from 'node:test'
import assert from 'node:assert/strict'
import { Line3, PerspectiveCamera, Vector3 } from 'three'
import { clubs, RADIUS } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { cameraPose, approachSurvey } from '../src/render/director.js'
import { swingPose } from '../src/render/swing.js'

test('the first approach follows the wedge hand path, hinge and return',()=>{
  const round=new Round()
  const replay=new Replay(round)
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  // Grip and, where visible, the hosel in the 640 × 360 recording.
  const tracks=[
    [1274,291,229,320,315],[1302,291,224,306,288],[1305,279,186,226,106],
    [1308,266,136,229,61],[1311,264,124,249,90],[1315,267,168,211,96],
    [1317,289,215,217,187],[1319,292,229,306,318],[1320,294,222],
    [1323,272,141,249,58],[1325,262,130,283,74],[1327,257,136,328,136],
    [1330,264,152],[1350,286,220],[1370,289,244],[1376,288,247,382,249],
    [1385,280,260,346,205],[1394,274,286,289,197],[1404,270,303,268,215],
    [1420,261,304],[1430,249,325],[1442,238,346],[1468,250,324]
  ]
  replay.seek(tracks[0][0])
  let last=tracks[0][0]
  for(const [frame,u,v,tx,ty] of tracks){
    replay.tick((frame-last)/30)
    last=frame
    assert.equal(cameraPose(camera,round),true)
    const {origin,aim,course,club,type,swingTime,power}=round
    const ground=course.height(origin.x,origin.z)
    const p=swingPose(swingTime,club,type,power,origin.y-ground)
    const check=(point,x,y,tolerance)=>{
      const screen=point.clone().multiply(new Vector3(1,.906,1))
      screen.z-=p.reach
      screen.applyAxisAngle(new Vector3(0,1,0),Math.PI/2-aim)
      screen.add(origin.clone().setY(ground)).project(camera)
      const error=Math.hypot(320*(1+screen.x)-x,180*(1-screen.y)-y)
      assert.ok(error<tolerance,'frame '+frame+' error '+error.toFixed(2)+' px')
    }
    check(p.grip,u,v,6)
    if(tx!==undefined)check(p.grip.clone().addScaledVector(p.shaft,p.shaftLength),tx,ty,10)
    if(frame<=1420)assert.equal(p.release,0)
    if(frame>=1442)assert.equal(p.release,1)
  }
})

test('the wedge clears the body and turf between recorded frames',()=>{
  let previous
  const nearest=new Vector3()
  for(let step=-201;step<1200;step++){
    const p=swingPose(step/240,clubs[11],'Full',1,RADIUS)
    const headBase=new Vector3(0,.592246,.009027).applyQuaternion(p.torsoQ).add(p.pelvis)
    const head=new Vector3(0,.102427,.038811).applyQuaternion(p.neckQ).add(headBase)
    const crown=new Vector3(0,.055,.009).applyQuaternion(p.headQ).add(head)
    const tip=p.grip.clone().addScaledVector(p.shaft,p.shaftLength)
    const shaft=new Line3(p.grip,tip)
    const along=new Vector3(0,1,0).applyQuaternion(p.clubQ)
    assert.ok(along.distanceTo(p.shaft)<1e-8)
    for(const [point,radius] of [[headBase,.093],[head,.124],[crown,.132]]){
      shaft.closestPointToPoint(point,true,nearest)
      assert.ok(nearest.distanceTo(point)>radius,'shaft clearance at step '+step)
    }
    assert.ok(tip.y*.906>RADIUS-.001,'turf clearance at step '+step)
    if(previous){
      assert.equal(p.shaftLength,previous.shaftLength)
      assert.ok(p.grip.distanceTo(previous.grip)<.055,'grip speed at step '+step)
      assert.ok(p.clubQ.angleTo(previous.clubQ)<.18,'face rotation at step '+step)
    }
    previous=p
  }
})

test('the approach survey rises before the guide clears, then follows both aim adjustments',()=>{
  const round=new Round(),replay=new Replay(round)
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  const triggers=[
    [940,1.47,158],[945,1.76,163],[950,2.95,182],[954,4.17,194],
    [968,8.45,204],[985,11.15,204],[1005,12.25,233],[1010,12.4,225],
    [1016,12.51,215,326],[1080,12.52,215,326],[1100,12.52,215,323],
    [1130,12.52,215,331],[1150,12.52,215,363],[1190,12.52,215,374],
    [1272,12.52,215,381],[1273,1.47,215]
  ]
  for(const [frame,height,row,pinX] of triggers){
    replay.seek(frame)
    const visible=cameraPose(camera,round)
    assert.equal(visible,frame<955||frame===1273)
    assert.equal(round.scout,frame>=946&&frame<1273)
    assert.ok(Math.abs(camera.position.y-height)<.08)
    const labels=approachSurvey(frame)
    assert.ok(Math.abs(labels.targetRow-row)<2)
    if(pinX){
      const cup=round.course.pin.clone().project(camera)
      assert.ok(Math.hypot(320*(cup.x+1)-pinX,180*(1-cup.y)-164)<3)
      assert.ok(Math.abs(pinX-labels.pinColumn)<2)
    }
  }
})

test('the landing camera follows the wedge and keeps its own momentum through the bounce',()=>{
  const r=new Round(),replay=new Replay(r)
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  const marks=new Map([
    [1469,[320,238,379,257]],[1473,[326,251]],[1490,[325,226]],
    [1510,[321,216]],[1516,[320,213]],[1522,[322,208]],
    [1529,[325,214,400,37]],[1537,[327,255,400,85]],
    [1546,[311,270,399,118]],[1560,[285,287,404,138]],
    [1579,[288,293]],[1590,[294,295,420,142]],
    [1612,[308,296]],[1634,[319,290]],[1667,[320,278,422,137]]
  ])
  const imageError=(world,x,y)=>{
    const p=world.clone().project(camera)
    return Math.hypot(320*(1+p.x)-x,180*(1-p.y)-y)
  }
  const velocity=new Vector3()
  let last,first
  for(let frame=1469;frame<1686;frame+=.25){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),false)
    if(marks.has(frame)){
      const [x,y,u,v]=marks.get(frame)
      assert.ok(imageError(r.current,x,y)<2.8,'ball at '+frame)
      if(u)assert.ok(imageError(r.course.pin,u,v)<8,'pin at '+frame)
    }
    if(last){
      const movement=camera.position.clone().sub(last).multiplyScalar(120)
      if(frame>1469.25)assert.ok(movement.distanceTo(velocity)<1.7,'camera jolt at '+frame)
      velocity.copy(movement)
    }
    if(frame===1516.25)first=camera.position.clone()
    last=camera.position.clone()
  }
  assert.ok(Math.abs(r.ball.carry/.9144-101.25)<.02)
  assert.ok(Math.abs(r.ball.distance/.9144-98.29)<.02)
  assert.equal(r.ball.lie,'Fairway')
  replay.seek(1516.25)
  cameraPose(camera,r)
  assert.ok(first.distanceTo(camera.position)<1e-8)
  const {x,z}=r.current.clone().sub(r.course.pin)
  assert.ok(Math.abs(.844*x+.537*z+1.87)<.03)
})
