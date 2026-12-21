import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Round } from '../src/game/round.js'
import { cameraPose, cutTime } from '../src/render/director.js'

test('live misses stay in view over the lip, down the cliff and through the penalty',()=>{
  const sight=new Vector3()
  for(const [hole,club,angle,loft,power,lie] of [
    [17,0,-.1,-8,1.075,'Water'], // two skips past the towers
    [8,0,0,0,1,'Water'],         // straight over the ravine
    [8,0,0,8,.77,'Rocks'],       // the steep strike catches the cliff
    [8,0,0,8,.78,'Water'],       // rolls off the rim after eight bounces
    [5,0,.076,-8,.85,'Rocks'],
    [6,1,.212,-8,1,'Rocks'],
    [9,1,.29,8,1,'Rocks'],       // one skip off the widened right bluff
    [9,1,.34,8,1,'Water'],
    [10,1,.1217,0,.93,'Rocks']
  ]){
    const r=new Round(hole),c=r.course
    if(r.club.index!==club)r.changeClub(club-r.club.index)
    r.loft=loft
    r.aim+=angle
    r.fire(power)
    assert.equal(r.predicted.lie,lie)
    r.tick(r.windup+cutTime(r)+1/240)
    const wide=new PerspectiveCamera(36,16/9,.04,3000)
    const tall=new PerspectiveCamera(36,9/16,.04,3000)
    let eye,rotation
    for(;;){
      const p=r.current
      for(const lens of [wide,tall]){
        cameraPose(lens,r)
        const q=p.clone().project(lens)
        assert.ok(Math.abs(q.x)<.96&&Math.abs(q.y)<.95&&Math.abs(q.z)<=1,
          'lost the ball on '+hole+' at '+r.swingTime)
      }
      if(!eye)eye=wide.position.clone()
      if(rotation)assert.ok(rotation.angleTo(wide.quaternion)<.08)
      rotation=wide.quaternion.clone()
      assert.ok(eye.distanceTo(wide.position)<1e-5)
      for(let j=0;j<80;j++){
        sight.lerpVectors(eye,p,j/80)
        assert.ok(sight.y>=Math.max(c.sea,c.height(sight.x,sight.z)),
          'hidden by terrain on '+hole+' at '+r.swingTime)
      }
      if(r.state!=='flight')break
      r.tick(1/60)
    }
    assert.equal(r.state,'result')
    r.tick(.22)
    cameraPose(wide,r)
    assert.ok(rotation.angleTo(wide.quaternion)<1e-5)
    r.advance()
    assert.equal(r.state,'aim')
    assert.equal(r.lie,'Tee Box')
  }
})

test('the ninth right shoulder can hold a short three-wood in the rough',()=>{
  const r=new Round(9),c=r.course
  r.changeClub(1-r.club.index)
  r.loft=8
  r.aim+=.146
  r.fire(1)
  const b=r.predicted,{x,z}=b.position
  assert.equal(b.phase,'rest')
  assert.equal(b.lie,'Rough')
  assert.equal(b.bounces,2)
  assert.ok(c.shore(x,-z)>25&&c.cut(x,-z)>2.1)
})
