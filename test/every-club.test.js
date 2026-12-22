import test from 'node:test'
import assert from 'node:assert/strict'
import { Round } from '../src/game/round.js'
import { RADIUS } from '../src/game/physics.js'
import { LiveStroke } from '../src/render/stroke.js'
import { playedPose } from '../src/render/swing.js'

// A player may take any club from any lie, also those that no automatic
// choice would suggest. Each has a pose of its own from address to let-down.
test('every club can be swung and let down from every lie',()=>{
  for(const lie of ['Fairway','Rough','Bunker'])for(let index=0;index<14;index++){
    const r=new Round(2,{seed:3}),c=r.course
    let d=150
    for(let k=0;k<9000;k++,d*=1.0004){
      const a=k*2.399963,x=c.pin.x+d*Math.cos(a),z=c.pin.z+d*Math.sin(a)
      if(c.surface(x,z)!==lie||c.normal(x,z).y<.96)continue
      r.origin.set(x,c.height(x,z)+RADIUS,z)
      break
    }
    r.strokes=1
    r.prepare()
    assert.equal(r.lie,lie)
    r.changeClub(index-r.club.index)
    assert.equal(r.club.index,index)
    const stroke=new LiveStroke(),ground=c.height(r.origin.x,r.origin.z)
    const pose=()=>{
      const p=stroke.pose(r,r.swingTime,ground)??playedPose(r,r.swingTime,ground,1)
      assert.ok(Number.isFinite(p.grip.x+p.grip.y+p.grip.z+(p.clubQ?.w??0)),`${r.club.name} from ${lie} at ${r.swingTime}`)
    }
    r.begin()
    for(let i=0;i<52;i++)r.tick(1/60)
    pose()
    r.release(0,0)
    for(let i=0;i<300&&(r.state==='swing'||r.state==='flight');i++){
      r.tick(1/60)
      if(i%6===0)pose()
    }
  }
})
