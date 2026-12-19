import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { cameraPose } from '../src/render/director.js'
import { firstHouses } from '../src/render/firstHouses.js'
import { onFirstApproach, woodlandPlan } from '../src/render/woodland.js'

test('the opening green has a repeatable treeline clear of both fairways',()=>{
  const {course:c}=new Round()
  const plan=woodlandPlan(c)
  assert.deepEqual(plan,woodlandPlan(c))
  // The drive still has the two large oaks marking the sand and the roof.
  assert.equal(onFirstApproach(-5.5,261.1),false)
  assert.equal(onFirstApproach(20.6,209.4),false)
  assert.equal(onFirstApproach(20.24,287.1),true)
  for(const {x,d,h,w,y,tile,light} of plan){
    assert.ok([x,d,h,w,y,light].every(Number.isFinite))
    assert.ok(h>0&&w>0&&light>0)
    assert.ok(Number.isInteger(tile)&&tile>=0&&tile<8)
    const u=.844*(x-c.turn)-.537*(d-c.length)
    const v=.537*(x-c.turn)+.844*(d-c.length)
    if(v>205)continue // distant skyline
    assert.equal(y,c.height(x,-d))
    assert.ok(c.green(x,d)>4&&c.sand(x,d)>1)
    if(v>56&&v<200){
      const center=50+.226*(v-72)-.86*Math.sin(v*.078)
      assert.ok(Math.abs(u-center)>15.8,'tree on neighbouring fairway')
    }
  }
})

test('the wedge camera clears the right crowns and can see the flag',()=>{
  const round=new Round(),replay=new Replay(round)
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  replay.seek(1274)
  cameraPose(camera,round)
  const marks=woodlandPlan(round.course)
    .filter(t=>t.d<285&&t.x>48&&t.x<98)
    .map(t=>new Vector3(t.x,t.y+t.h,-t.d).project(camera))
    .map(p=>[320*(1+p.x),180*(1-p.y)])
  for(const [x,y] of [[573,103],[644,69]]){
    assert.ok(marks.some(([a,b])=>Math.abs(a-x)<20&&Math.abs(b-y)<18))
  }
  assert.ok(marks.every(([x])=>x>525))
})

test('the bank and the neighbouring hole share one opaque housing draw',()=>{
  const {course}=new Round(),scene=new Scene()
  firstHouses(scene,course)
  assert.equal(scene.children.length,1)
  const [{geometry,material}]=scene.children
  const {position,color}=geometry.attributes
  assert.equal(position.count,color.count)
  assert.equal(position.count%3,0)
  assert.ok(position.array.every(Number.isFinite))
  assert.ok(color.array.every(Number.isFinite))
  assert.equal(material.transparent,false)
  geometry.dispose()
  material.dispose()
})
