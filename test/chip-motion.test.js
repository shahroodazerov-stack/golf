import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Line3, PerspectiveCamera, Scene, Vector3 } from 'three'
import { clubs, RADIUS } from '../src/game/physics.js'
import { Golfer } from '../src/render/golfer.js'
import { swingPose } from '../src/render/swing.js'

const wedge=clubs[12]
const pose=(frame,power,height=RADIUS)=>swingPose(frame/30,wedge,'Chip',power,height)
const tip=p=>p.grip.clone().addScaledVector(p.shaft,p.shaftLength)
const scaled=v=>v.clone().multiply(new Vector3(1,.906,1))

test('the first chip and the short chip have distinct takeaways and wrist sets',()=>{
  // Compare in the fixed address camera, independently of later pans.
  // The observations are grip midpoint and hosel in the 640 x 360 clip.
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  camera.position.set(-.094,1.34,4.55)
  camera.rotation.set(-.045,-.02165,0,'YXZ')
  camera.updateMatrixWorld()
  function check(frame,power,contact,gx,gy,tx,ty,tolerance){
    const p=pose(frame-contact,power)
    function error(v,u,w){
      const projected=new Vector3(v.z-p.reach,v.y*.906,-v.x).project(camera)
      return Math.hypot((1+projected.x)*320-u,(1-projected.y)*180-w)
    }
    assert.ok(error(p.grip,gx,gy)<5,'grip at frame '+frame)
    assert.ok(error(tip(p),tx,ty)<tolerance,'hosel at frame '+frame)
  }
  for(const [frame,gx,gy,tx,ty] of [
    [1840,284,231,319,317],[1846,283,230,300,311],[1849,282,225,276,266],
    [1851,280,218,259,226],[1852,279,214,251,209],[1853,277,209,234,172],
    [1854,280,215,252,211],[1855,282,223,272,254],[1856,283,230,295,299],
    [1857,285,231,314,318]
  ])check(frame,.97,1857.25,gx,gy,tx,ty,6)
  for(const [frame,gx,gy,tx,ty] of [
    [13265,278,234,300,314],[13267,277,233,294,305],
    [13268,277,230,282,274],[13269,277,233,298,304],[13271,280,234,317,319]
  ])check(frame,.298,13271.5,gx,gy,tx,ty,14)
})

test('the chip accelerates through the ball with a level low point and a rigid shaft',()=>{
  let speed=0
  for(const power of [.001,.05,.198,.298,.6,.97]){
    for(const height of [RADIUS,RADIUS+.033]){
      const p=pose(0,power,height)
      const ball=new Vector3(0,height,p.reach)
      assert.ok(scaled(tip(p)).distanceTo(ball)<1e-6)
      const before=scaled(tip(pose(-.125,power,height)))
      const after=scaled(tip(pose(.125,power,height)))
      assert.ok(before.x<0&&after.x>0)
      assert.ok(before.y>height&&after.y>height)
      const velocity=after.sub(before).multiplyScalar(120)
      assert.ok(Math.abs(velocity.z)<.2&&Math.abs(velocity.y)<.01)
      if(height===RADIUS){
        assert.ok(velocity.x>speed,'contact speed at power '+power)
        speed=velocity.x
      }
    }
  }
  assert.ok(speed>12&&speed<17)
  assert.ok(pose(-30,.02).grip.equals(pose(-30,1).grip))
})

test('chip follows through without elbow flips, lifting the lead foot or losing the grip',()=>{
  const rig=JSON.parse(readFileSync(new URL('../public/assets/player.json',import.meta.url)))
  const player=new Golfer(new Scene(),{rig,geometry:{}},true)
  const origin=new Vector3(0,RADIUS,0)
  const up=new Vector3(0,1,0),near=new Vector3()
  for(const power of [.005,.29,.61,.97]){
    let previous
    for(let step=-155;step<=920;step++){
      const p=pose(step/8,power)
      player.update(origin,0,wedge,'Chip',step/240,power,0,p)
      const {head,footL,lowerL,lowerR,handL,handR}=player.bones
      const end=tip(p)
      const line=new Line3(p.grip.clone().addScaledVector(p.shaft,-.12*p.shaftLength),end)
      const distance=bone=>line.closestPointToPoint(bone.position,true,near).distanceTo(bone.position)
      assert.ok(Math.abs(scaled(end).distanceTo(scaled(p.grip))-.744)<1e-8)
      assert.ok(up.clone().applyQuaternion(p.clubQ).distanceTo(p.shaft)<1e-8)
      assert.ok(Math.min(line.start.y,end.y)*.906>RADIUS-1e-6)
      assert.ok(distance(head)>.21&&distance(lowerR)>.17&&distance(lowerL)>.17)
      assert.ok(distance(handL)<.028)
      if(step<=86*8)assert.ok(!p.release&&distance(handR)<.014)
      if(step>=100*8)assert.ok(p.relaxed&&p.release===1&&distance(handR)>.25)
      if(previous){
        assert.ok(footL.position.equals(previous.foot))
        assert.ok(lowerL.position.distanceTo(previous.left)<.03)
        assert.ok(lowerR.position.distanceTo(previous.right)<.03)
        assert.ok(p.grip.distanceTo(previous.grip)<.028)
        assert.ok(p.clubQ.angleTo(previous.club)<.12)
      }
      previous={foot:footL.position.clone(),left:lowerL.position.clone(),
        right:lowerR.position.clone(),grip:p.grip,club:p.clubQ}
    }
  }
})
