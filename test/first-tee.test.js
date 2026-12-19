import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Course } from '../src/game/course.js'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { cameraPose } from '../src/render/director.js'

test('the first tee stays level up to the raised left cut and looks over the wall',()=>{
  const c=new Course(1)
  for(const d of [0,1,2,3,4]){
    assert.equal(c.surface(-2.88,-d),'Tee Box')
    assert.equal(c.height(-2.88,-d),0)
    assert.equal(c.surface(-3.4,-d),'Light Rough')
    assert.ok(c.height(-3.4,-d)>.043)
    assert.ok(c.height(-4.15,-d)<-.06)
  }
  for(const d of [6.32,7,8.55,10,11.4]){
    const h=c.height(-7,-d)
    assert.ok(h<-.36&&h>-.56,'wall foot at '+d)
  }
})

test('the curb turns below the right marker and around the next tee',()=>{
  const r=new Round(),camera=new PerspectiveCamera(36,16/9,.04,3000)
  new Replay(r).seek(465)
  cameraPose(camera,r)
  const c=r.course
  for(const [d,u,v] of [[5,618,256],[7,519,241],[9,462,232],[11,425,226],
    [12,407,222],[14,388,214],[16,386,209],[19,389,202]]){
    const x=c.path(d)-c.pathRadius(d),y=c.height(x,-d)
    const point=new Vector3(x,y,-d)
    const p=point.clone().project(camera)
    // Projecting into the right place is insufficient if the upper
    // shoulder hides the concrete as the track turns downhill.
    for(let i=1;i<48;i++){
      const ray=camera.position.clone().lerp(point,i/48)
      assert.ok(c.height(ray.x,ray.z)<ray.y,'curb hidden at '+d)
    }
    assert.ok(Math.hypot(320*(p.x+1)-u,180*(1-p.y)-v)<5,'inside curb at '+d)
    assert.equal(c.surface(x+.01,-d),'Path')
    assert.notEqual(c.surface(x-.01,-d),'Path')
  }
})
