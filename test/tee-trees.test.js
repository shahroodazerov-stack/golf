import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { cameraPose } from '../src/render/director.js'
import { teeStand } from '../src/render/teeTrees.js'

test('the two rows of trees leave a clear cart path at the opening tee',()=>{
  const {course:c}=new Round()
  for(const [,x,d,h,w] of teeStand){
    assert.ok([x,d,w,h].every(Number.isFinite))
    assert.ok(h>0&&w>0)
    assert.ok(Math.abs(x-c.path(d))>c.pathRadius(d)+.25)
    assert.ok(Math.abs(x-c.center(d))>c.width(d)+.9)
  }
})

test('the pale trunks and the dark pine frame the opening shot',()=>{
  const round=new Round(),replay=new Replay(round)
  const lens=new PerspectiveCamera(36,16/9,.04,3000)
  replay.seek(465)
  cameraPose(lens,round)
  const pixel=(x,d,h)=>{
    const mark=new Vector3(x,round.course.height(x,-d)+h,-d).project(lens)
    return [320*(1+mark.x),180*(1-mark.y)]
  }
  const marks=teeStand.map(([,x,d,h])=>pixel(x,d,x<0?h:0))
  for(const [x,y] of [[36,53],[395,185],[439,184],[484,199]]){
    assert.ok(marks.some(([a,b])=>Math.abs(a-x)<16&&Math.abs(b-y)<13))
  }
  const [x,y]=pixel(7,7.8,0)
  assert.ok(x>612&&x<635&&y>220&&y<246)
})
