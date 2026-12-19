import test from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight, Vector3} from 'three'
import {Round} from '../src/game/round.js'
import {courseLight} from '../src/render/shadows.js'

function sun(){
  const light=new DirectionalLight()
  light.userData={direction:new Vector3(),chipExposure:{value:1}}
  return light
}

test('the survey casts the pin shadow on the green and returns the light to the player',()=>{
  const light=sun(),r=new Round(),c=r.course
  courseLight(light,r,null,true)
  assert.ok(light.userData.direction.distanceTo(c.sun)<1e-6)
  r.origin=new Vector3(9.856,.147,-231.421)
  r.type='Full'
  courseLight(light,r,null,true)
  const address=light.position.clone()
  assert.ok(light.target.position.equals(r.origin))
  const direction=light.userData.direction
  assert.ok(direction.distanceTo(new Vector3(-.905,.269,.329))<.002)
  courseLight(light,r,null,false)
  assert.ok(light.target.position.equals(c.pin))
  const shadow=c.pin.clone().addScaledVector(direction,-2.15/direction.y)
  assert.ok(Math.abs(shadow.x-c.pin.x-6.8)<.1)
  assert.ok(Math.abs(shadow.z-c.pin.z+2.44)<.1)
  courseLight(light,r,null,true)
  assert.ok(light.position.equals(address))
})

test('the fifteenth green and the closing flyover keep their own shadow extents after a seek',()=>{
  const light=sun(),lens=light.shadow.camera
  const r=new Round(15)
  r.replay={frame:33400}
  courseLight(light,r,null,false)
  assert.equal(lens.top,24)
  assert.ok(light.target.position.equals(r.course.pin))
  r.replay.frame=33444
  courseLight(light,r,null,true)
  assert.equal(lens.top,11)
  assert.ok(light.target.position.equals(r.origin))
  const last=new Round(18)
  courseLight(light,last,{name:'lastGreen'},false)
  assert.equal(lens.top,31)
  courseLight(light,last,null,true)
  assert.deepEqual([lens.left,lens.bottom,lens.right,lens.top],[-11,-11,11,11])
})
