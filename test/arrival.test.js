import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera,Quaternion,Vector3 } from 'three'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { walkIn,openingCamera } from '../src/render/opening.js'
import { swingPose } from '../src/render/swing.js'

const up=new Vector3(0,1,0)
const world=(pose,v)=>v.clone().multiply(pose.scale).applyAxisAngle(up,pose.yaw).add(pose.origin)
function ankle(p,sign,q=new Quaternion().setFromAxisAngle(up,sign*.125)){
  const v=new Vector3(sign*p.stance,.078,.03)
  p.step(sign,v,q)
  return v
}

test('both walkers stay within leg reach and keep their support foot down',()=>{
  const r=new Round()
  new Replay(r).seek(20)
  for(const caddie of [true,false]){
    for(let f=12;f<(caddie?292:178);f++){
      const p=walkIn(r,f,caddie)
      assert.ok(p.pelvis.y>.86,'hip height at '+f)
      let contact=false
      for(const sign of [-1,1]){
        const q=new Quaternion().setFromAxisAngle(up,sign*.125)
        const foot=ankle(p,sign,q)
        const socket=new Vector3(sign*.114715,-.005209,-.011326).applyQuaternion(p.hipQ).add(p.pelvis)
        assert.ok(foot.distanceTo(socket)<=.903,'leg reach at '+f)
        const sole=Math.min(...[-.055,.187].map(z=>new Vector3(0,-.075,z).applyQuaternion(q).y+foot.y))
        assert.ok(sole>-.006,'shoe below surface at '+f)
        if(sole<.012)contact=true
      }
      assert.ok(contact,'support at '+f)
    }
  }
  const right=f=>{const p=walkIn(r,f,true);return world(p,ankle(p,-1)).setY(0)}
  assert.ok(right(16).distanceTo(right(34))<1e-6)
  assert.ok(right(85).distanceTo(right(284))<1e-6)
})

test('clubhead rises for inspection and returns to address in the dolly view',()=>{
  const r=new Round(),camera=new PerspectiveCamera(36,16/9,.04,3000)
  new Replay(r).seek(30)
  const neutral=swingPose(-1,r.club,r.type,r.power,r.origin.y)
  for(const [f,x,y] of [[26,304,296],[72,296,277],[92,296,182],[108,305,222],
    [124,352,247],[132,342,264],[140,318,294],[160,316,295],[177,316,295]]){
    const p=walkIn(r,f)
    assert.equal(p.shaftLength,neutral.shaftLength)
    assert.ok(Math.abs(p.shaft.length()-1)<1e-6)
    const head=world(p,p.grip.clone().addScaledVector(p.shaft,p.shaftLength))
    openingCamera(camera,f)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    head.project(camera)
    assert.ok(Math.hypot(320*(head.x+1)-x,180*(1-head.y)-y)<3,'club at '+f)
  }
  const end=walkIn(r,177)
  assert.ok(end.grip.distanceTo(neutral.grip)<1e-7)
  assert.ok(end.pelvis.distanceTo(neutral.pelvis)<1e-7)
  assert.ok(world(end,end.grip.clone().addScaledVector(end.shaft,end.shaftLength)).distanceTo(r.origin)<.002)
})

test('the first shot pans across the tee and then lifts above it',async()=>{
  const {cameraPose}=await import('../src/render/director.js')
  const r=new Round(),camera=new PerspectiveCamera(36,16/9,.04,3000)
  r.fire()
  cameraPose(camera,r)
  // Tracked from frame 465. The path, bench and canopy have distinct
  // parallax as the camera tilts back down and rises behind the player.
  const points=[[428,222,13],[155,199,15],[155,133,71]]
  const world=points.map(([x,y,d])=>{
    const ray=new Vector3(x/320-1,1-y/180,.5).unproject(camera).sub(camera.position)
    return camera.position.clone().addScaledVector(ray,-d/ray.z)
  })
  let prev=473
  for(const [f,...offsets] of [
    [507,[3,13],[3,12],[4,13]],
    [519,[10,36],[9,35],[11,35]],
    [540,[12,46],[10,45],[13,45]],
    [570,[9,49],[8,48],[11,48]],
    [590,[6,48],[5,48],[8,47]],
    [620,[3,44],[2,43],[6,40]],
    [650,[0,36],[0,35],[3,31]],
    [658,[-1,33],[0,32],[2,28]]
  ]){
    r.tick((f-prev)/30)
    prev=f
    assert.equal(cameraPose(camera,r),true)
    for(const [i,point] of world.entries()){
      const v=point.clone().project(camera)
      const dx=320*(v.x+1)-points[i][0],dy=180*(1-v.y)-points[i][1]
      assert.ok(Math.hypot(dx-offsets[i][0],dy-offsets[i][1])<5.5,'tracking at '+f)
    }
  }
})
