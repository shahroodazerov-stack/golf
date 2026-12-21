import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera } from 'three'
import { DT, RADIUS, simulate } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'
import { cameraPose } from '../src/render/director.js'

const [drive,iron,chip]=shots.slice(19,22)
const near=(a,b,t)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)

function uphill(){
  const r=new Round(6)
  r.adjust(drive.aim-r.aim)
  r.fire(drive.power)
  r.tick(20)
  r.advance()
  assert.equal(r.lie,'Fairway')
  assert.equal(r.club.name,'5 Iron')
  assert.equal(r.loft,iron.loft)
  assert.equal(r.predicted.lie,'Green')
  return r
}

function strike(r,shot,contacts,peaks){
  r.adjust(shot.offset,0,0,shot.loft-r.loft)
  r.fire(shot.power)
  r.tick(r.windup)
  const ball=r.ball,high=[]
  while(!ball.done){
    const count=ball.bounces
    const incoming=ball.velocity.clone()
    r.tick(DT)
    const p=ball.position
    if(ball.bounces!==count){
      assert.equal(ball.lie,'Green')
      near(shot.contact+30*ball.time,contacts[count],.6)
      if(!count){
        const n=r.course.normal(p.x,p.z)
        const ratio=ball.velocity.clone().projectOnPlane(n).length()/incoming.projectOnPlane(n).length()
        near(ratio,shot===iron ? .33 : .68,.01)
      }
      if(ball.phase==='flight'){
        assert.ok(ball.rim.dot(ball.velocity)<0)
        near(ball.rim.length(),ball.spin*RADIUS,1e-8)
      }
    }
    if(ball.bounces&&ball.phase==='flight'){
      const clearance=p.y-r.course.height(p.x,p.z)-RADIUS
      assert.ok(clearance>=-1e-8)
      const i=ball.bounces-1
      high[i]=Math.max(high[i]??0,clearance)
    }
  }
  assert.equal(ball.bounces,contacts.length)
  assert.equal(high.length,peaks.length)
  for(const [i,h] of high.entries())near(h,peaks[i],Math.max(.001,h*.01))
  assert.ok(ball.position.distanceTo(r.predicted.position)<1e-8)
}

test('a live five clears the bluff and leaves the short chip from the first cut',()=>{
  const r=uphill()
  // First contacts read from the recording. The last tiny skips,
  // heights and retained speeds are inferred from the fitted arcs.
  strike(r,iron,[12963,12999,13014,13021.4,13025,13027],[1.815,.312,.070,.020,.005])
  assert.equal(r.ball.phase,'rest')
  assert.equal(r.ball.lie,'Light Rough')
  r.advance()
  assert.equal(r.type,'Chip')
  near(r.distance,5.598,.015)
  strike(r,chip,[13286.5,13293.5,13297,13299],[.066,.019,.005])
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.resultName,'Eagle')
})

test('small changes in power release smoothly through the back edge',()=>{
  const r=uphill()
  r.adjust(iron.offset)
  let prev
  for(let i=-32;i<=32;i++){
    const b=simulate(r.origin,r.shot(iron.power+i*.00005),r.course)
    assert.equal(b.phase,'rest')
    if(prev){
      assert.ok(b.firstBounce>prev.firstBounce)
      assert.ok(b.distance>prev.distance)
      assert.ok(b.position.distanceTo(prev.position)<.016)
    }
    prev=b
  }
})

test('the two green tripods follow the skips and the zoom into the cup',()=>{
  const r=new Round(),rep=new Replay(r),lens=new PerspectiveCamera(36,16/9,.04,3000)
  // Ball centres at 640 x 360. The ball disappears into the player's
  // legs before emerging above the tracer in the side view.
  for(const samples of [
    [[12963,333,239],[12975,324,177],[12981,325,171],[12993,328,196],[12999,327,229],
      [13005,325,220],[13014,325,234],[13022,325,237],[13045,324,245],[13082,320,251]],
    [[13660,428,270],[13671,372,247],[13673,363,254],[13677,354,246],
      [13681,346,248],[13685,342,247],[13695,333,244],[13712,320,239],[13740,297,234]]
  ]){
    let eye
    for(const [frame,x,y] of samples){
      rep.seek(frame)
      const view=rep.view
      cameraPose(lens,view)
      eye??=lens.position.clone()
      assert.ok(lens.position.distanceTo(eye)<1e-8)
      const p=view.current.clone().project(lens)
      assert.ok(Math.hypot(320*(1+p.x)-x,180*(1-p.y)-y)<3.2,'frame '+frame)
    }
  }
})
