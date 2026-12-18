import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { Round, CONTACT } from '../src/game/round.js'
import { clubs, RADIUS, FOOT } from '../src/game/physics.js'
import { swingPose } from '../src/render/swing.js'
import { cameraPose, toScreen } from '../src/render/director.js'

test('putter target is measured in feet when switching clubs',()=>{
  const r=new Round()
  r.changeClub(12)
  assert.equal(r.target,r.distance/FOOT)
})

test('each club reaches the ball at impact',()=>{
  for(const club of clubs){
    const types=club.index===13?['Putt']:club.index===12?['Full','Chip','Pitch','Splash']:['Full']
    for(const type of types)for(const height of [RADIUS,RADIUS+.033]){
      const pose=swingPose(0,club,type,.97,height)
      const end=pose.grip.clone().addScaledVector(pose.shaft,pose.shaftLength)
      end.y*=.906
      assert.ok(end.distanceTo(new Vector3(0,height,pose.reach))<.002,club.name)
    }
  }
})

test('first swing follows the measured hand path and launches between frames 498 and 499',()=>{
  const r=new Round()
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  const up=new Vector3(0,1,0)
  function check(point,u,v,tolerance,label){
    const {x,y}=toScreen(point,camera)
    assert.ok(Math.hypot(6.4*x-u,3.6*y-v)<=tolerance,label)
  }
  // Estimated midpoint of both hands in the 640 x 360 recording.
  const observations=[
    [473,239,236],[478,231,237],[482,211,226],[485,182,183],[487,178,142],
    [490,189,131],[493,192,147],[496,218,210],[497,239,229],[498,246,231],
    [499,240,222],[500,238,209],[502,228,164],[503,217,145],[507,200,141],
    [510,206,155],[516,207,165],[530,209,175]
  ]
  let last=473
  r.fire()
  for(const [frame,u,v] of observations){
    r.tick((frame-last)/30)
    last=frame
    cameraPose(camera,r)
    const pose=swingPose(r.swingTime,r.club,r.type,r.power,r.origin.y)
    const hand=pose.grip.clone()
    hand.y*=.906
    hand.z-=pose.reach
    hand.applyAxisAngle(up,Math.PI/2-r.aim)
    check(hand,u,v,7,'grip at frame '+frame)
    assert.equal(r.state,frame<CONTACT?'swing':'flight')
    if(frame===499)check(r.current,315,241,6,'ball at frame 499')
  }
})

test('opening broadcast cuts on frame 659 and follows the ball to rest',()=>{
  const r=new Round()
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  r.fire()
  let previous=473
  for(const [frame,u,v] of [[658],[659,320,232],[679,320,201],[719,333,146],
    [739,350,188],[759,369,220],[799,393,244],[839,368,270]]){
    r.tick((frame-previous)/30)
    previous=frame
    assert.equal(cameraPose(camera,r),frame===658)
    const {x,y}=toScreen(r.current,camera)
    if(frame>658)assert.ok(Math.hypot(6.4*x-u,3.6*y-v)<5,'ball on frame '+frame)
  }
})

test('three-wood shaft clears the head and neck between follow-through frames',async()=>{
  const {Line3}=await import('three')
  const r=new Round()
  r.fire()
  const closest=new Vector3()
  for(let f=473;f<659;f+=.125){
    if(f>473)r.tick(1/240)
    const p=swingPose(r.swingTime,r.club,r.type,r.power,r.origin.y)
    const neck=new Vector3(0,.592246,.009027).applyQuaternion(p.torsoQ).add(p.pelvis)
    const head=new Vector3(0,.102427,.038811).applyQuaternion(p.neckQ).add(neck)
    const crown=new Vector3(0,.055,.009).applyQuaternion(p.headQ).add(head)
    const shaft=new Line3(p.grip,p.grip.clone().addScaledVector(p.shaft,p.shaftLength))
    for(const [point,radius] of [[neck,.093],[head,.124],[crown,.132]]){
      shaft.closestPointToPoint(point,true,closest)
      assert.ok(closest.distanceTo(point)>radius,'shaft clearance at '+f)
    }
  }
})
