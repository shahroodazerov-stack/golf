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

test('three-wood shoulders, elbows, hips and knees follow the recorded swing',async()=>{
  const {readFileSync}=await import('node:fs')
  const {Scene}=await import('three')
  const {Golfer}=await import('../src/render/golfer.js')
  const {Replay}=await import('../src/game/replay.js')
  const rig=JSON.parse(readFileSync(new URL('../public/assets/player.json',import.meta.url)))
  const model=new Golfer(new Scene(),{rig,geometry:{}},true)
  const round=new Round(), replay=new Replay(round)
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  // Image coordinates estimated from the 640 x 360 clip, left then right.
  const tracks=[
    [485,242,177,211,158,222,191,196,178,212,225,194,221,226,263,202,267],
    [491,241,178,223,167,217,162,198,160,212,224,196,222,229,262,203,267],
    [498,233,170,222,168,238,198,220,202,211,217,203,220,222,260,221,265],
    [505,218,170,250,180,193,167,231,167,207,226,226,230,215,270,225,274],
    [520,224,198,254,200,193,201,230,199,219,252,238,253,222,297,238,298],
    [650,200,224,242,232,191,252,230,252,203,281,222,283,212,328,225,331]
  ]
  for(const [frame,...xy] of tracks){
    replay.seek(frame)
    cameraPose(camera,round)
    const r=replay.view
    model.update(r.origin,r.aim,r.club,r.type,r.swingTime,r.power,0)
    model.root.updateMatrixWorld(true)
    const errors=[]
    for(const joint of ['upper','lower','thigh','shin'])for(const side of ['L','R']){
      const point=model.bones[joint+side].getWorldPosition(new Vector3())
      const {x,y}=toScreen(point,camera)
      errors.push(Math.hypot(x*6.4-xy.shift(),y*3.6-xy.shift()))
    }
    // Occluded limbs are less reliable, especially at the top of the swing.
    errors.sort((a,b)=>a-b)
    assert.ok((errors[3]+errors[4])/2<9&&errors[7]<21,'joint projection at '+frame)
  }
})

test('three-wood tracer bends right over the apex before the landing cut',()=>{
  const r=new Round()
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  r.fire()
  let last=473
  for(const [f,x,y,tipX,tipY] of [
    [473,312,79],[510,313,131],[530,320,130],[550,320,128],
    [580,319,128,320,130],[610,316,123,320,136],
    [635,314,117,320,141],[658,313,109,320,147]
  ]){
    r.tick((f-last)/30)
    last=f
    cameraPose(camera,r)
    const line=(r.ball?r.trail:r.line).map(p=>p.clone().project(camera))
    const peak=line.reduce((a,b)=>a.y>b.y?a:b)
    const error=(p,u,v)=>Math.hypot(320*(1+p.x)-u,180*(1-p.y)-v)
    assert.ok(error(peak,x,y)<3,'top at '+f)
    if(tipX){
      assert.ok(error(line.at(-1),tipX,tipY)<4,'tip at '+f)
      assert.ok(error(r.current.clone().project(camera),tipX,tipY)<4,'ball at '+f)
    }
  }
})

test('the long, middle and short irons clear the neck and release without snapping',async()=>{
  const {Line3}=await import('three')
  const closest=new Vector3()
  for(const index of [2,5,8,10])for(const power of [.19,.98,1.075]){
    let previous,tip,span
    for(let step=-200;step<=600;step++){
      const p=swingPose(step/240,clubs[index],'Full',power,RADIUS)
      const neck=new Vector3(0,.592246,.009027).applyQuaternion(p.torsoQ).add(p.pelvis)
      const head=new Vector3(0,.102427,.038811).applyQuaternion(p.neckQ).add(neck)
      const crown=new Vector3(0,.055,.009).applyQuaternion(p.headQ).add(head)
      const shaft=new Line3(p.grip,p.grip.clone().addScaledVector(p.shaft,p.shaftLength))
      for(const [point,radius] of [[neck,.093],[head,.124],[crown,.132]]){
        shaft.closestPointToPoint(point,true,closest)
        assert.ok(closest.distanceTo(point)>radius,'shaft clearance at step '+step)
      }
      shaft.start.y*=.906
      shaft.end.y*=.906
      span??=shaft.distance()
      assert.ok(Math.abs(shaft.distance()-span)<1e-8)
      if(previous){
        assert.ok(p.clubQ.angleTo(previous.clubQ)<.27)
        assert.ok(tip.distanceTo(shaft.end)*240<52)
      }
      previous=p
      tip=shaft.end
    }
  }
})
