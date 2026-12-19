import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { Round } from '../src/game/round.js'
import { cameraPose } from '../src/render/director.js'
import { Tracer } from '../src/render/guide.js'

test('live bunker guide uses the simulated arc and ends at the first landing',()=>{
  const r=new Round(12),camera=new PerspectiveCamera(36,16/9,.04,3000)
  const guide=new Tracer(new Scene())
  r.lie='Bunker'
  r.type='Splash'
  r.power=.8256
  r.predict()
  cameraPose(camera,r)
  guide.update(r,camera)
  const count=1+guide.geo.drawRange.count/6
  const middle=i=>new Vector3().fromArray(guide.vertices,6*i)
    .lerp(new Vector3().fromArray(guide.vertices,6*i+3),.5)
  assert.ok(guide.mesh.visible)
  assert.ok(count>3)
  assert.equal(count,1+Math.ceil(r.predicted.firstBounce*20))
  for(let i=0;i<count-1;i++)assert.ok(middle(i).distanceTo(r.line[i])<.00005)
  assert.ok(middle(count-1).distanceTo(r.targetPoint)<.00005)
  assert.ok(Math.abs(r.plannedDistance-r.predicted.carry)<.001)
})
