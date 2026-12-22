import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {Round} from '../src/game/round.js'
import {cameraPose,cutTime} from '../src/render/director.js'

// A lie on cut grass or in the rough about so far from the flag.
function lie(r,d,turn){
  const c=r.course
  for(let j=0;j<60;j++){
    const a=turn+j*.4,x=c.pin.x+d*Math.cos(a),z=c.pin.z+d*Math.sin(a)
    if(!['Fairway','Rough','Light Rough'].includes(c.surface(x,z))||c.normal(x,z).y<.95)continue
    r.origin=new Vector3(x,c.height(x,z)+.021335,z);r.strokes=1;r.prepare()
    return true
  }
}

test('a shot at the flag keeps ball and flag in one calm picture',()=>{
  let filmed=0
  for(const [hole,d,turn,aside] of [[2,105,.4,0],[4,64,2,.03],[6,150,1,0],[7,0,0,0],[9,58,3,-.03],[13,108,.5,0],[15,130,2,.03],[18,82,1,0]]){
    const r=new Round(hole,{seed:hole+3}),c=r.course
    if(d&&!lie(r,d,turn))continue
    r.aim+=aside;r.fire(1);r.tick(r.windup+cutTime(r)+1/240)
    if(r.state!=='flight'||r.predicted.phase==='penalty')continue
    const left=c.pin.distanceTo(r.predicted.position)
    if(left>20)continue
    filmed++
    const wide=new PerspectiveCamera(36,16/9,.04,3000),tall=new PerspectiveCamera(36,9/16,.04,3000)
    let last
    for(;;){
      for(const lens of [wide,tall]){
        cameraPose(lens,r)
        const q=r.current.clone().project(lens)
        assert.ok(Math.abs(q.x)<.9&&Math.abs(q.y)<.9&&q.z<1,`lost the ball on ${hole} at ${r.swingTime}`)
      }
      const eye=wide.position
      assert.ok(eye.y>c.height(eye.x,eye.z)+.8,`lens in the ground on ${hole}`)
      if(last)assert.ok(last.angleTo(wide.quaternion)*60<1.4,`jerk on ${hole} at ${r.swingTime}`)
      last=wide.quaternion.clone()
      if(r.state!=='flight')break
      r.tick(1/60)
    }
    const flag=c.pin.clone().setY(c.pin.y+1.7).project(wide)
    assert.ok(Math.abs(flag.x)<1&&Math.abs(flag.y)<1&&flag.z<1,`no flag at the end on ${hole}`)
  }
  assert.ok(filmed>=5,`only ${filmed} shots came near the flag`)
})
