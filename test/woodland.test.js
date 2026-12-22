import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { cameraPose } from '../src/render/director.js'
import { firstHouses } from '../src/render/firstHouses.js'
import { bankTrees, firstRidge, galleryTrees, onFirstApproach, woodlandPlan } from '../src/render/woodland.js'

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

test('the bank and the neighbouring hole are drawn in two opaque batches',()=>{
  const {course}=new Round(),scene=new Scene()
  firstHouses(scene,course)
  assert.equal(scene.children.length,2,'the homes share one draw and the rest another')
  for(const {geometry,material} of scene.children){
    const {position,color,normal}=geometry.attributes
    assert.equal(position.count,color.count)
    assert.equal(position.count%3,0)
    assert.ok(position.count<240000)
    for(const {array} of [position,color,normal])assert.ok(array.every(Number.isFinite))
    assert.equal(material.transparent,false)
    geometry.dispose()
    material.dispose()
  }
})

test('both the rough and the rope leave room for the opening gallery',()=>{
  const {course:c}=new Round()
  for(const [,x,d,h,w] of [...bankTrees,...galleryTrees]){
    assert.ok(h>0&&w>0)
    assert.ok(Math.abs(x-c.center(d))>c.width(d)+1)
    assert.ok(Math.abs(x-c.path(d))>c.pathRadius(d)+1)
    assert.ok(c.sand(x,d)>1&&c.green(x,d)>4)
  }
  for(const {x,d} of woodlandPlan(c)){
    const u=.844*(x-c.turn)-.537*(d-c.length)
    const v=.537*(x-c.turn)+.844*(d-c.length)
    if(u> -16&&u< -3)assert.ok(v<22||v>28,'tree in the corner gallery')
  }
})

test('the reverse putt sees the sun above the oaks and three pines on the left',()=>{
  const {course:c}=new Round()
  const lens=new PerspectiveCamera(36,16/9,.04,3000)
  lens.position.set(69.946,-.819,-326.891)
  lens.rotation.set(.005,2.640896,0,'YXZ')
  lens.updateMatrixWorld()
  const apex=([,x,d,h])=>new Vector3(x,c.height(x,-d)+h,-d).project(lens)
  const sun=new Vector3(-.76672,.19871,.61045).multiplyScalar(500).add(lens.position).project(lens)
  for(const p of bankTrees.map(apex)){
    assert.ok(p.x>.43&&p.x<sun.x-.085)
    assert.ok(p.y<sun.y-.09)
  }
  const pines=galleryTrees.filter(([kind])=>kind==='pine').map(apex)
  for(const x of [106,145,210]){
    assert.ok(pines.some(p=>Math.abs(320*(1+p.x)-x)<7&&p.y>.1&&p.y<.5))
  }
})

test('the saddle keeps its low profile without changing the tee markers',()=>{
  const {course:c}=new Round()
  const tee={x:-8.7,d:18.78,y:0,h:5.76,w:4.92}
  const distant={x:73.8,d:54.49,y:0,h:19.71,w:21.84}
  const copy={...tee}
  firstRidge(c,tee)
  firstRidge(c,distant)
  assert.deepEqual(tee,copy)
  assert.ok(distant.h>7&&distant.h<15)
  assert.ok(distant.w>10&&distant.w<21.84)
})
