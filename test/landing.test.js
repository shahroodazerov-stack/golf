import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Round } from '../src/game/round.js'
import { cameraPose } from '../src/render/director.js'

test('first fairway chase keeps the near lip and far oak on their filmed tracks',()=>{
  const r=new Round(),camera=new PerspectiveCamera(36,16/9,.04,3000)
  const c=r.course
  const point=(x,d)=>new Vector3(x,c.height(x,-d),-d)
  const oak=point(-5.5,261.1)
  const near=[]
  // Sample the field that also determines the ball's bunker lie.
  for(let d=225;d<241;d+=.08)for(let x=-6;x<5;x+=.08){
    if(Math.abs(c.sand(x,d))<.055)near.push(point(x,d))
  }
  const pixel=p=>{
    const v=p.clone().project(camera)
    return [320*(1+v.x),180*(1-v.y)]
  }
  r.fire()
  let last=473
  // Frame, rightmost sand pixel, and oak base when it comes back in view.
  for(const [f,x,y,u,v] of [
    [659,286,159],[680,265,83],[690,254,63],[700,240,31],
    [738,166,77,156,39],[750,138,105,142,72],[765,93,115,123,82],
    [770,75,117,116,81],[780,34,119,99,81],
    [800,null,null,63,81],[820,null,null,29,79],[840,null,null,4,78]
  ]){
    r.tick((f-last)/30)
    last=f
    assert.equal(cameraPose(camera,r),false)
    if(x!==null){
      const [a,b]=near.map(pixel).reduce((p,q)=>p[0]>q[0]?p:q)
      assert.ok(Math.hypot(a-x,b-y)<10,'sand lip at '+f)
    }
    if(u!==undefined){
      const [a,b]=pixel(oak)
      assert.ok(Math.hypot(a-u,b-v)<6,'oak at '+f)
    }
    assert.ok(camera.position.y>c.height(camera.position.x,camera.position.z)+.8)
  }
  assert.equal(c.surface(13.5,-271),'Bunker')
  assert.equal(c.surface(9.86,-231.42),'Fairway')
})
