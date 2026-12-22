import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Course } from '../src/game/course.js'
import { behindCliff, cliffs, contour, relief, survey } from '../src/render/cliff.js'


const built=new Map()
const cliffsOf=hole=>{
  if(!built.has(hole)){
    const course=new Course(hole)
    built.set(hole,{course,sheets:cliffs(new T.Scene(),course)})
  }
  return built.get(hole)
}

test('every coastal hole gets a rock face, and no inland hole does',()=>{
  for(const hole of [4,5,6,7,8,9,10,17,18])assert.ok(cliffsOf(hole).sheets.length,`hole ${hole}`)
  for(const hole of [1,2,11,13,16])assert.equal(cliffsOf(hole).sheets.length,0,`hole ${hole}`)
})

test('the rock stands seaward of the smooth face and never above the turf',()=>{
  for(const hole of [6,8,10]){
    const {course,sheets}=cliffsOf(hole)
    let checked=0
    for(const {geometry} of sheets){
      const {position,rock}=geometry.attributes
      for(let i=0;i<position.count;i++){
        const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
        assert.ok(Number.isFinite(x+y+z))
        // Light terms stay within what the material expects.
        for(const v of [rock.getX(i),rock.getY(i),rock.getZ(i)])assert.ok(v>=0&&v<=1.11,`light ${v}`)
        if(rock.getW(i)<.01){
          // The rim is tucked under the grass.
          assert.ok(y<course.height(x,z)+.12,`hole ${hole} rim ${x},${y},${z}`)
          checked++
        }
      }
    }
    assert.ok(checked>40)
  }
})

test('relief only ever pushes the face out',()=>{
  for(let i=0;i<4000;i++){
    const out=relief(i*.37-700,(i*1.7)%22-14,i*.53-900,(i*.61)%20,16)
    assert.ok(out>-1.1&&out<7,`relief ${out}`)
  }
})

test('the shoreline comes out as long chains with the land on one side',()=>{
  const {course}=cliffsOf(6),field=survey(course),chains=contour(field,4.5)
  const long=chains.toSorted((a,b)=>b.length-a.length)[0]
  assert.ok(long.length>300)
  for(let i=1;i<long.length;i++)assert.ok(Math.hypot(long[i][0]-long[i-1][0],long[i][1]-long[i-1][1])<3)
})

test('the ground steps back behind the rock but not under play',()=>{
  const {course}=cliffsOf(6)
  assert.equal(behindCliff(course,0,0,10,3),10)
  assert.equal(behindCliff(course,0,0,course.sea+2,-3),course.sea+2)
  assert.ok(behindCliff(course,0,0,course.sea+15,-3)<course.sea+12)
  const inland=new Course(2)
  assert.equal(behindCliff(inland,0,0,10,-3),10)
})

test('cliffs stay within their share of the frame',()=>{
  for(const [hole,{sheets}] of [...built])for(const total of [sheets.reduce((a,m)=>a+m.geometry.index.count/3,0)])assert.ok(total<160000,`hole ${hole}: ${total}`)
})
