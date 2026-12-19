import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { broadcastAt } from '../src/game/broadcast.js'
import { fairwayCamera } from '../src/render/broadcast.js'

test('the crane frames the flag and the tent at three points along the move',()=>{
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  const project=(v,x,y)=>{
    v.project(camera)
    assert.ok(Math.hypot((1+v.x)*320-x,(1-v.y)*180-y)<9)
  }
  for(const [frame,px,py,tx,ty] of [[2625,530,360,559,295],[2760,428,332,552,273],[2895,326,293,542,251]]){
    const cue=broadcastAt(frame)
    assert.equal(cue.name,'fairway')
    fairwayCamera(camera,cue.age)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    project(new Vector3(.56,0,-39.17),px,py)
    project(new Vector3(20.14,-1.46,-56.78),tx,ty)
  }
})

test('the timecode controls exposure, panels and cuts on both sides of a seek',()=>{
  assert.equal(broadcastAt(undefined),undefined)
  assert.equal(broadcastAt(3100),undefined)
  for(const frame of [2594,2600,2912,2929,2930,6423,6436])assert.equal(broadcastAt(frame).brightness,0)
  assert.ok(Math.abs(broadcastAt(2610).brightness-.58)<.02)
  const lodge=broadcastAt(6210)
  assert.equal(lodge.name,'lodge')
  assert.equal(lodge.panel,1)
  assert.equal(lodge.through,2)
  assert.equal(broadcastAt(2760).panel,1)
  assert.equal(broadcastAt(2880).panel,0)
  assert.equal(broadcastAt(2960).name,null)
  assert.equal(broadcastAt(2960).aim,1)
  assert.deepEqual(broadcastAt(6210),lodge)
  for(let f=2400;f<6600;f+=.5){
    const cue=broadcastAt(f)
    if(!cue)continue
    for(const key of ['brightness','panel','quest','player','aim'])assert.ok(cue[key]>=0&&cue[key]<=1)
  }
})

test('the crane view over seventeen precedes the sixth tee without changing the score',async()=>{
  const {Course}=await import('../src/game/course.js')
  const {peninsulaCamera}=await import('../src/render/broadcast.js')
  const c=new Course(17)
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,x,y] of [[11565,338,176],[11640,350,192],[11760,368,220]]){
    const cue=broadcastAt(frame)
    assert.equal(cue.name,'peninsula')
    assert.equal(cue.through,5)
    peninsulaCamera(camera,c,cue.age)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const p=c.pin.clone().project(camera)
    assert.ok(Math.hypot((1+p.x)*320-x,(1-p.y)*180-y)<2)
  }
  assert.equal(broadcastAt(11835).brightness,0)
  assert.equal(broadcastAt(11895).name,null)
})

test('the green between two stands gives way to the reverse view of the eighth tee',async()=>{
  const {groveCamera}=await import('../src/render/broadcast.js')
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,x,y] of [[15450,400,224],[15690,384,259]]){
    const cue=broadcastAt(frame)
    assert.equal(cue.name,'grove')
    assert.equal(cue.through,7)
    groveCamera(camera,cue.age)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const p=new Vector3(0,0,-50).project(camera)
    assert.ok(Math.hypot((1+p.x)*320-x,(1-p.y)*180-y)<1)
  }
  assert.equal(broadcastAt(15730).brightness,0)
  assert.equal(broadcastAt(15751).name,null)
})

test('the last putt dissolves into the aerial with three loading pulses and progression',()=>{
  assert.equal(broadcastAt(40912),undefined)
  for(const frame of [40913,40945,41021,41138,41228,41325,41519]){
    const cue=broadcastAt(frame)
    assert.equal(cue.name,'peninsula')
    assert.equal(cue.age,frame-40913)
    assert.equal(cue.through,18)
    assert.equal(cue.progress,frame===41325)
  }
  for(const frame of [40946,41138,41227])assert.equal(broadcastAt(frame).load,1)
  for(const frame of [40952,41154,41232])assert.equal(broadcastAt(frame).load,0)
})

test('the scoreboard, reward and new match use the last 416 frames of the recording',()=>{
  for(const frame of [41520,41565,41685,41745,41825]){
    const cue=broadcastAt(frame)
    assert.equal(cue.name,'results')
    assert.equal(cue.course,true)
    assert.equal(cue.age,frame-41520)
  }
  assert.equal(broadcastAt(41565).reward,0)
  assert.equal(broadcastAt(41685).reward,1)
  assert.equal(broadcastAt(41790).reward,0)
  assert.equal(broadcastAt(41826).name,'club')
  assert.equal(broadcastAt(41935).age,109)
})

test('the golfer advances onto the mat in two steps with a planted supporting foot',async()=>{
  const {clubPose}=await import('../src/render/clubhouse.js')
  function foot(age,side){
    const pose=clubPose(age)
    const ankle=new Vector3()
    pose.step(side,ankle,{multiply(){}})
    return ankle.multiply(pose.scale).applyAxisAngle(new Vector3(0,1,0),pose.yaw).add(pose.origin)
  }
  assert.ok(foot(31,-1).distanceTo(foot(48,-1))<.002)
  assert.ok(foot(56,1).distanceTo(foot(72,1))<.002)
  assert.ok(foot(38,1).y>foot(28,1).y+.056)
  assert.ok(foot(64,-1).y>foot(54,-1).y+.056)
  for(let age=16;age<=109;age++){
    const p=clubPose(age)
    assert.ok(Math.abs(p.shaft.length()-1)<1e-6)
    assert.ok(p.grip.y+p.shaft.y*p.shaftLength>.41)
  }
})

test('cutaways build a finite ground mesh with the same path zones as playable holes',async()=>{
  const {broadcastCourse}=await import('../src/render/broadcast.js')
  const {surfaceMesh}=await import('../src/render/terrain.js')
  for(const lodge of [false,true]){
    const course=broadcastCourse(lodge)
    const {geom,cols,rows}=surfaceMesh(course)
    for(const attribute of ['position','zones','bank']){
      const buffer=geom.getAttribute(attribute)
      assert.equal(buffer.count,cols*rows)
      assert.ok(buffer.array.every(Number.isFinite))
    }
    assert.equal(course.pathRadius(40),1.5)
    geom.dispose()
  }
})
