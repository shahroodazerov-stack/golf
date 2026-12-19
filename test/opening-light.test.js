import test from 'node:test'
import assert from 'node:assert/strict'
import { DirectionalLight } from 'three'
import { Course } from '../src/game/course.js'
import { updateLight } from '../src/render/landscape.js'

test('first-hole exposure follows the chip and resets on a backwards seek',()=>{
  const course=new Course()
  const light=new DirectionalLight()
  const exposure={value:1}
  light.userData={direction:course.sun.clone(),chipExposure:exposure}
  for(const [time,value] of [[-.3,1],[.1,1],[.65,.615],[.98,.23],[2.72,.76],[4.7,0],[-.2,1]]){
    updateLight(light,course,course.pin,{type:'Chip',swingTime:time})
    assert.ok(Math.abs(exposure.value-value)<1e-6)
    assert.equal(light.target.position.distanceTo(course.pin),0)
  }
  updateLight(light,course,course.pin,{type:'Putt',swingTime:1.2})
  assert.equal(exposure.value,1)
  updateLight(light,course,course.tee)
  assert.equal(exposure.value,1)
  assert.ok(light.userData.direction.distanceTo(course.sun)<1e-6)
})
