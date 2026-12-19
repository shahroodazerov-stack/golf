import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Course } from '../src/game/course.js'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { cameraPose } from '../src/render/director.js'
import { teeSpectators, retainingWall } from '../src/render/firstTeeGallery.js'

test('both galleries clear the mown strip, cart track and entrance to the terrace',()=>{
  const c=new Course(1)
  const fans=teeSpectators(c)
  assert.ok(fans.length>160)
  for(const [i,{x,d}] of fans.entries()){
    assert.ok(c.cut(x,d)>.33)
    assert.ok(x<c.path(d)-c.pathRadius(d)-.55)
    if(d>53&&d<67)assert.ok(x> -9)
    for(let j=0;j<i;j++){
      assert.ok(Math.hypot(x-fans[j].x,d-fans[j].d)>.66)
    }
  }
})

test('the shaded group lines up behind the wall in the opening address',()=>{
  const r=new Round(),replay=new Replay(r)
  replay.seek(465)
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  cameraPose(camera,r)
  function project(p){
    p.project(camera)
    return [320*(1+p.x),180*(1-p.y)]
  }
  const wall=retainingWall(),pos=wall.attributes.position
  const edge=[]
  for(let i=0;i<pos.count;i++){
    if(pos.getZ(i)<-11&&pos.getY(i)>0)edge.push(project(new Vector3().fromBufferAttribute(pos,i)))
  }
  assert.ok(edge.length>0)
  const [col,row]=edge.sort((a,b)=>b[0]-a[0])[0]
  assert.ok(Math.hypot(col-53,row-201)<5)
  wall.dispose()
  const crowd=teeSpectators(r.course)
  for(const [shirt,x] of [[0x69c6d3,21],[0xb82930,52],[0xd980a2,61],[0xf6e5a0,388]]){
    const fan=crowd.find(p=>p.style?.shirt===shirt)
    const head=new Vector3(fan.x,r.course.height(fan.x,-fan.d)+1.84*fan.style.height,-fan.d)
    const [u,v]=project(head)
    assert.ok(Math.abs(u-x)<5)
    assert.ok(v<row)
  }
})
