import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { cameraPose } from '../src/render/director.js'
import { oakStem, teeStand } from '../src/render/teeTrees.js'

test('the two rows of trees leave a clear cart path at the opening tee',()=>{
  const {course:c}=new Round()
  for(const [,x,d,h,w] of teeStand){
    assert.ok([x,d,w,h].every(Number.isFinite))
    assert.ok(h>0&&w>0)
    assert.ok(Math.abs(x-c.path(d))>c.pathRadius(d)+.25)
    assert.ok(Math.abs(x-c.center(d))>c.width(d)+.9)
  }
})

test('the bent oak has finite tapering rings and outward normals at each fork',()=>{
  const trunk=oakStem(new Vector3(7,-.42,-7.8))
  const {position,normal,color,uv}=trunk.attributes
  for(const attr of [position,normal,color,uv]){
    assert.ok(attr.array.every(Number.isFinite))
    assert.equal(attr.count,position.count)
  }
  const a=new Vector3(),b=new Vector3(),d=new Vector3(),n=new Vector3()
  for(let i=0;i<position.count;i++){
    n.fromBufferAttribute(normal,i)
    assert.ok(Math.abs(n.length()-1)<1e-5)
  }
  let aligned=0
  const indices=trunk.index.array
  for(let i=0;i<indices.length;i+=3){
    a.fromBufferAttribute(position,indices[i])
    b.fromBufferAttribute(position,indices[i+1])
    d.fromBufferAttribute(position,indices[i+2])
    n.fromBufferAttribute(normal,indices[i])
    const face=b.sub(a).cross(d.sub(a))
    assert.ok(face.lengthSq()>1e-13)
    if(face.dot(n)>0)aligned++
  }
  assert.ok(aligned>indices.length/3*.99)
  trunk.computeBoundingBox()
  assert.ok(trunk.boundingBox.min.y<-.55&&trunk.boundingBox.max.y>7)
  trunk.dispose()
})

test('the pale trunks and the dark pine frame the opening shot',()=>{
  const round=new Round(),replay=new Replay(round)
  const lens=new PerspectiveCamera(36,16/9,.04,3000)
  replay.seek(465)
  cameraPose(lens,round)
  const pixel=(x,d,h)=>{
    const mark=new Vector3(x,round.course.height(x,-d)+h,-d).project(lens)
    return [320*(1+mark.x),180*(1-mark.y)]
  }
  const marks=teeStand.map(([,x,d,h])=>pixel(x,d,x<0?h:0))
  for(const [x,y] of [[36,53],[395,185],[439,184],[484,199]]){
    assert.ok(marks.some(([a,b])=>Math.abs(a-x)<16&&Math.abs(b-y)<13))
  }
  const [x,y]=pixel(7,7.8,0)
  assert.ok(x>612&&x<635&&y>220&&y<246)
})
