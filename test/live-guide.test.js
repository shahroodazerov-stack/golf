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

test('the chip preview stays on line before the recorded change in aim',async()=>{
  const {Replay}=await import('../src/game/replay.js')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  const guide=new Tracer(new Scene())
  for(const f of [1697,1744,1835,1857,1865]){
    replay.seek(f)
    cameraPose(camera,r)
    guide.update(r,camera)
    if(f===1744){assert.equal(guide.mesh.visible,false);continue}
    if(f===1865){
      assert.ok(r.trail.length>1)
      assert.equal(guide.geo.drawRange.count,6*(r.trail.length-1))
      continue
    }
    let top=360
    for(let j=0;j<=guide.geo.drawRange.count;j+=6){
      const p=new Vector3().fromArray(guide.vertices,j)
        .lerp(new Vector3().fromArray(guide.vertices,j+3),.5).project(camera)
      assert.ok(Math.abs(320*p.x)<3)
      top=Math.min(top,180-180*p.y)
    }
    assert.ok(Math.abs(top-(f===1697?195:150))<4)
    assert.equal(guide.colors[3]===0,f===1857)
  }
})
