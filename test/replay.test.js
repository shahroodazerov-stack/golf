import test from 'node:test'
import assert from 'node:assert/strict'
import {Round} from '../src/game/round.js'
import {Replay,shots,lastFrame} from '../src/game/replay.js'

test('rewind, seek and playback agree at impact, camera cuts and result holds',()=>{
  const a=new Round(),b=new Round(),linear=new Replay(a),random=new Replay(b)
  linear.seek(0)
  for(const frame of [343,449,473,498,499,659,900,920,946,1273,1319,1320,1469,1680,1686,1817,1858,2140,2273,2408,2480,2520,lastFrame]){
    while(linear.frame<frame)linear.tick(Math.min(.023,(frame-linear.frame)/30))
    random.seek(frame)
    assert.equal(a.state,b.state,'frame '+frame)
    assert.equal(a.scout,b.scout)
    assert.equal(a.strokes,b.strokes)
    assert.ok(a.current.distanceTo(b.current)<1e-7,'frame '+frame)
    assert.deepEqual(a.scores,b.scores)
    random.seek(0)
  }
  assert.equal(a.scores[0],4)
  assert.equal(a.history.length,4)
  assert.equal(b.history.length,0)
  assert.ok(linear.paused)
})

test('every replay setup follows the previous ball to rest',()=>{
  const r=new Round(),replay=new Replay(r)
  for(const next of shots.slice(1)){
    replay.seek(next.start-1)
    assert.equal(r.ball.phase,'rest')
    const point=r.current.clone()
    replay.seek(next.start)
    assert.equal(r.state,'aim')
    assert.ok(point.distanceTo(r.origin)<1e-8)
  }
  replay.seek(2488)
  assert.equal(r.ball.phase,'holed')
  replay.seek(1319)
  assert.equal(r.state,'swing')
  assert.equal(r.history.length,1)
  assert.equal(r.scores.length,0)
})

test('the approach cuts at 1469 and the two short shots keep the golfer in view',async()=>{
  const {PerspectiveCamera}=await import('three')
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const r=new Round(),replay=new Replay(r)
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,visible] of [[465,true],[659,false],[1468,true],[1469,false],
    [1515,false],[1590,false],[1935,true],[2445,true]]){
    replay.seek(frame)
    assert.equal(cameraPose(camera,r),visible,'frame '+frame)
    if(frame===1590 || frame===1515){
      const p=toScreen(r.current,camera)
      const [x,y]=frame===1515?[321,215]:[286,292]
      assert.ok(Math.hypot(p.x*6.4-x,p.y*3.6-y)<3)
    }
  }
})

test('opening dolly keeps the ball in place and frames the caddie and tee sign',async()=>{
  const {Vector3,PerspectiveCamera}=await import('three')
  const {cameraPose,toScreen}=await import('../src/render/director.js')
  const {walkIn}=await import('../src/render/opening.js')
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,x,y] of [[15,561,188],[65,570,185],[150,606,168],[240,658,150]]){
    replay.seek(frame)
    cameraPose(camera,r)
    const ball=toScreen(r.current,camera)
    const sign=toScreen(new Vector3(4.84,1.36,-5.77),camera)
    assert.ok(Math.abs(ball.x*6.4-315)<3 && Math.abs(ball.y*3.6-295)<1)
    assert.ok(Math.hypot(sign.x*6.4-x,sign.y*3.6-y)<14)
    assert.ok(walkIn(r,frame,true).origin.x>0)
    assert.ok(walkIn(r,frame,false).origin.x<0)
  }
  assert.ok(walkIn(r,150).origin.distanceTo(walkIn(r,151).origin)<.001)
})
