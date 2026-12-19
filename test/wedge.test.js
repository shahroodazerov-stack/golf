import test from 'node:test'
import assert from 'node:assert/strict'
import { Line3, PerspectiveCamera, Vector3 } from 'three'
import { clubs, RADIUS } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { cameraPose } from '../src/render/director.js'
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
