import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Round } from '../src/game/round.js'
import { BallFlight, DT, RADIUS } from '../src/game/physics.js'
import { Replay, shots } from '../src/game/replay.js'
import { cameraPose, cutTime } from '../src/render/director.js'

test('the opening three wood loses height through seven measured contacts',()=>{
  const r=new Round()
  r.fire()
  const b=new BallFlight(r.origin,r.shot(),r.course)
  const peak=[]
  while(!b.done){
    b.step()
    if(!b.bounces)continue
    const i=b.bounces-1,p=b.position
    const height=p.y-r.course.height(p.x,p.z)-RADIUS
    assert.ok(height>=-1e-8)
    peak[i]=Math.max(peak[i]??0,height)
  }
  const impacts=b.events.filter(e=>e.type==='bounce')
  // The tracer obscures the first touch. Later peaks and contact times
  // come from fitting the rising and falling parts of the visible arcs.
  const measured=[704,733.74,749.17,759.57,768.03,775.50,779.83]
  assert.equal(impacts.length,measured.length)
  for(const [i,f] of measured.entries()){
    assert.ok(Math.abs(30*impacts[i].time+shots[0].contact-f)<.45,'impact '+i)
  }
  for(const [i,h] of [1.232,.309,.159,.101,.070,.027,0].entries()){
    assert.ok(Math.abs(peak[i]-h)<.009,'peak '+i)
  }
  assert.equal(b.phase,'rest')
  assert.equal(b.lie,'Fairway')
  assert.ok(b.position.distanceTo(r.predicted.position)<1e-8)
  assert.ok(b.position.distanceTo(new Vector3(9.853965,.147344,-231.421814))<.001)
})

test('the chase follows the ground and leaves the top of the first skip in view',()=>{
  const r=new Round(),replay=new Replay(r)
  const lens=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,x,y] of [
    [659,320.6,232.1],[693,320.8,202.9],[710,324.8,177.7],[722,336.9,140.9],
    [733,343.9,186.4],[740,353,188],[749,360.8,215],[755,367,214],
    [760,371.2,224.2],[765,376.4,223.5],[780,388.1,234],[800,392.5,244.4],
    [820,384.3,257.6],[849,359.9,273.7],[911,320.1,278.6]
  ]){
    replay.seek(frame)
    cameraPose(lens,r)
    const p=r.current.clone().project(lens)
    assert.ok(Math.hypot((1+p.x)*320-x,(1-p.y)*180-y)<1.2,'frame '+frame)
    if(frame===722){
      const eye=lens.position.clone()
      r.current.y-=.4
      cameraPose(lens,r)
      assert.ok(lens.position.distanceTo(eye)<1e-8)
      assert.ok(r.current.clone().project(lens).y<p.y-.06)
      r.current.y+=.4
    }
  }
})

test('the first fairway camera leaves room for the release in landscape and portrait',()=>{
  const q=new Vector3()
  for(const [power,aim,loft] of [[.35,.09,-4],[.5,.04,-4],[.94,0,0],[.97,0,0],[.98,-.045,4],[1.075,0,0]]){
    const r=new Round()
    r.aim+=aim
    r.loft+=loft
    r.fire(power)
    r.tick(r.windup+cutTime(r)+DT)
    const lens=new PerspectiveCamera(36,16/9,.04,3000)
    let eye
    while(r.state==='flight'){
      for(const aspect of [16/9,9/19.5]){
        lens.aspect=aspect
        cameraPose(lens,r)
        const p=r.current.clone().project(lens)
        assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.8)
      }
      if(eye)assert.ok(eye.distanceTo(lens.position)<2)
      eye=lens.position.clone()
      for(let i=1;i<30;i++){
        q.lerpVectors(lens.position,r.current,i/30)
        assert.ok(q.y>r.course.height(q.x,q.z))
      }
      r.tick(8*DT)
    }
    assert.equal(r.ball.phase,'rest')
  }
})
