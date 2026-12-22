import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { Course } from '../src/game/course.js'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { cameraPose } from '../src/render/director.js'
import { fifteenthTrees, sycamores, aboveFifteenth } from '../src/render/fifteenthGrove.js'
import { fifteenthHouses } from '../src/render/fifteenthHouses.js'

test('the fifteenth keeps the drive, cart track and both approaches clear of trunks',()=>{
  const c=new Course(15),trees=fifteenthTrees(c)
  assert.deepEqual(trees,fifteenthTrees(c))
  assert.ok(aboveFifteenth(-28,413))
  assert.equal(aboveFifteenth(-31,221),false)
  for(const {x,d,h,w,y,tile,light} of trees){
    assert.ok([x,d,h,w,y,light].every(Number.isFinite))
    assert.ok(h>0&&w>0&&light>0)
    assert.ok(Number.isInteger(tile)&&tile>=0&&tile<8)
    assert.equal(y,c.height(x,-d))
    assert.ok(c.green(x,d)>4&&c.sand(x,d)>1)
  }
  for(const [x,d] of sycamores.concat(trees.map(t=>[t.x,t.d]))){
    if(d<0||d>c.length)continue
    assert.ok(Math.abs(x-c.center(d))>c.width(d))
    assert.ok(Math.abs(x-c.path(d))>c.pathRadius(d))
  }
})

test('pale trunks frame the player on both sides of the pitch reaction',()=>{
  const round=new Round(),replay=new Replay(round)
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  replay.seek(33535)
  cameraPose(camera,round)
  const marks=sycamores.map(([x,d])=>new Vector3(x,round.course.height(x,-d),-d).project(camera))
  for(const [x,y] of [[109,200],[185,205],[220,208],[432,237],[487,241],[541,242]]){
    assert.ok(marks.some(p=>Math.abs(320*(1+p.x)-x)<26&&Math.abs(180*(1-p.y)-y)<31))
  }
  assert.ok(marks.every(p=>Math.abs(p.x)>.12&&p.z>0&&p.z<1))
})

test('houses and the platform on fifteen share one opaque draw',()=>{
  const scene=new Scene()
  fifteenthHouses(scene,new Course(15))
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
