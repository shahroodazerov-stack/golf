import test from 'node:test'
import assert from 'node:assert/strict'
import { strokeTrace } from '../src/ui/meter.js'

test('meter returns through the centre and holds the recorded face angle',()=>{
  for(const putt of [true,false]){
    const point=f=>strokeTrace(f/30,15.24,-5.2,putt)
    assert.equal(point(0).bead,0)
    assert.ok(point(14).x<0&&point(14).y>.98)
    assert.ok(point(19).y>0)
    assert.ok(point(23).y<0)
    const settled=point(40)
    assert.equal(settled.bead,0)
    assert.ok(settled.x>0)
    assert.ok(settled.y<-.95)
    assert.deepEqual(point(130),settled)
    const prior=point(17.5)
    point(48)
    assert.deepEqual(point(17.5),prior)
  }
})

test('subframe samples stay within the dial even at maximum path error',()=>{
  for(const sign of [-1,1]){
    for(let f=0;f<=60;f+=.1){
      const p=strokeTrace(f/30,sign*28,-sign*20,false)
      assert.ok(Math.hypot(p.x,p.y)<=1.000001)
      assert.ok(Math.hypot(p.tailX,p.tailY)<=1.000001)
      for(const value of [p.bead,p.shine,p.contact])assert.ok(value>=0&&value<=1)
    }
  }
})

test('the return through the middle follows each measured swing cadence',()=>{
  for(const [index,putt,frame,observed] of [
    [0,false,19.875,-.07], [1,false,19.75,-.12],
    [2,false,19.75,-.46], [3,true,20,-.17], [6,true,19.5,.74]
  ]){
    const p=strokeTrace(frame/30,0,0,putt,index)
    assert.ok(Math.abs(p.y-observed)<.12,`stroke ${index+1} at ${frame}, y=${p.y}`)
  }
  for(let i=0;i<67;i++){
    for(let frame=0;frame<39;frame+=.375){
      const p=strokeTrace(frame/30,5,-10,false,i)
      assert.ok(Math.hypot(p.x,p.y)<=1.000001)
    }
  }
})
