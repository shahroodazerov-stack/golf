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
