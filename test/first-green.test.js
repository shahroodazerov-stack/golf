import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Course } from '../src/game/course.js'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { cameraPose } from '../src/render/director.js'

function onApproach(course,across,along){
  const n=.844**2+.537**2
  const x=course.pin.x+(.844*across+.537*along)/n
  const z=course.pin.z-(-.537*across+.844*along)/n
  return new Vector3(x,course.height(x,z),z)
}

test('the first green has one long bank and two traps divided by a strip of grass',()=>{
  const c=new Course(1)
  function lie(across,along){
    const p=onApproach(c,across,along)
    return c.surface(p.x,p.z)
  }
  for(const [x,z] of [[-13,-21],[-15,-10],[-12,7],[-10,17],[11,-4],[7,-14]]){
    assert.equal(lie(x,z),'Bunker')
  }
  assert.equal(lie(9,-8.5),'Rough')
  assert.equal(lie(-5,10),'Green')
  assert.equal(lie(-7,-9),'Green')
  assert.equal(lie(.47,-13.98),'Fringe')
  assert.equal(lie(.53,-14.8),'Fairway')
  const lip=onApproach(c,-13.16,-15),floor=onApproach(c,-15,-16)
  assert.ok(lip.y-floor.y>.55&&lip.y-floor.y<.85)
  assert.ok(lip.y>c.pin.y+1.95)
})

test('the rise behind the oak tapers into the left bank',()=>{
  const c=new Course(1)
  const oak=onApproach(c,-23,-53),ridge=onApproach(c,-35,-53)
  assert.ok(Math.abs(oak.y-3)<.1)
  assert.ok(Math.abs(ridge.y-5.5)<.15)
  let prev=oak
  for(let i=1;i<=100;i++){
    const p=onApproach(c,-23-i/4,-53)
    assert.ok(Math.abs(p.y-prev.y)<.09)
    prev=p
  }
})

// Follow both tips of the bank and the inner sand edges as the player
// changes aim. The camera pans about the ball, before the wedge swing.
test('the approach survey follows the first three greenside bunker rims',()=>{
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  const rims=[
    [-13.16,-15,80,226,156,219],
    [-8.93,20.03,252,101,297,100],
    [6.78,6.14,403,142,451,144],
    [3.52,-11.5,386,233,450,237]
  ]
  for(const f of [1016,1272]){
    replay.seek(f)
    cameraPose(camera,r)
    for(const [x,z,u,v,a,b] of rims){
      const p=onApproach(r.course,x,z)
      assert.ok(Math.abs(r.course.sand(p.x,-p.z))<.1)
      p.project(camera)
      const [i,j]=f===1016?[u,v]:[a,b]
      assert.ok(Math.hypot(320*(1+p.x)-i,180*(1-p.y)-j)<8,'rim at '+f+' '+[x,z])
    }
  }
})
