import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3, PerspectiveCamera } from 'three'
import { Round } from '../src/game/round.js'
import { cameraPose } from '../src/render/director.js'
import { teeSign, openingMarkers } from '../src/render/gallery.js'

test('the board beside the first cart path stays between the two views of the tee',()=>{
  const r=new Round(),c=r.course
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  cameraPose(camera,r)
  const at=teeSign(c)
  const outer=at.x+.405*Math.cos(.45)
  const station=-at.z-.405*Math.sin(.45)
  assert.ok(Math.abs(outer-c.path(station)+c.pathRadius(station))<.08)
  function project(point,u,v,tolerance){
    const a=point.project(camera)
    const delta=Math.hypot(320+320*a.x-u,180-180*a.y-v)
    assert.ok(delta<tolerance,`marker near ${u},${v} differs by ${delta} pixels`)
  }
  project(new Vector3(at.x,at.y+at.height/2,at.z),564,156,9)
  for(const [i,[x,z]] of openingMarkers.entries()){
    project(new Vector3(x,c.height(x,z)+.094,z),i?525:96,i?307:316,4)
  }
})

test('the seventeenth tee markers line up across three rows at address',async()=>{
  const {markerPairs,teeRope}=await import('../src/render/peninsula.js')
  const r=new Round(17),c=r.course
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  r.aim=-.000298171058
  cameraPose(camera,r)
  const centers=[[98,314],[528,305],[203,242],[404,240],null,[370,221]]
  assert.equal(markerPairs.length,centers.length)
  for(const [i,[x,d]] of markerPairs.entries()){
    if(!centers[i])continue // the player's hip hides the far left cube
    const [u,v]=centers[i]
    const p=new Vector3(x,c.height(x,-d)+.094,-d).project(camera)
    assert.ok(Math.hypot(320*(1+p.x)-u,180*(1-p.y)-v)<4)
  }
  const visitors=teeRope()
  assert.ok(visitors.length>170)
  for(const [i,{x,d}] of visitors.entries()){
    assert.ok(x>11&&c.shore(x,d)>1)
    for(let j=0;j<i;j++)assert.ok(Math.hypot(x-visitors[j].x,d-visitors[j].d)>.53)
  }
})
