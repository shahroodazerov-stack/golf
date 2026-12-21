import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { BallFlight, clubs, launch, RADIUS } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { Golfer } from '../src/render/golfer.js'
import { swingPose } from '../src/render/swing.js'
import { cameraPose } from '../src/render/director.js'

const rig=JSON.parse(readFileSync(new URL('../public/assets/player.json',import.meta.url)))
const model=()=>new Golfer(new Scene(),{rig,geometry:{}},true)
const putter=clubs[13]
const v=(...args)=>new Vector3(...args)

function stroke(actor,ball,aim,power,tap,t){
  const pose=swingPose(t/30,putter,'Putt',power,RADIUS,tap)
  actor.update(ball,aim,putter,'Putt',t/30,power,ball.y-RADIUS,pose)
  actor.root.updateMatrixWorld(true)
  return actor.club.children.find(part=>part.material.customProgramCacheKey()==='putter-head')
}

test('the blade accelerates through a putt, then stays behind the rolling ball',()=>{
  const green={
    pin:v(50,0,0),height:()=>0,surface:()=>'Green',
    normal:(x,z,n)=>n.set(0,1,0)
  }
  const actor=model(),ball=v(0,RADIUS,0),aim=Math.PI/2
  let length
  for(const [power,tap] of [
    [.001,true],[.016,true],[.02275,true],[.001,false],[.067,false],
    [.1086,false],[.2,false],[.64,false],[1,false],[1.075,false]
  ]){
    const shot=launch({club:putter,power,type:'Putt',aim})
    const motion=new BallFlight(ball,shot,green)
    const place=f=>stroke(actor,ball,aim,power,tap,f)
    const blade=place(0),grip=actor.club.children.find(part=>part.material.customProgramCacheKey()==='putter-grip')
    const face=blade.worldToLocal(ball.clone().add(v(-RADIUS,0,0)))
    const marker=f=>place(f).localToWorld(face.clone())
    const velocity=marker(.0001).sub(marker(-.0001)).multiplyScalar(150000)
    assert.ok(Math.abs(shot.v.x/velocity.x-1.56)<.001)
    assert.ok(Math.abs(velocity.y)<.1&&Math.abs(velocity.z)<.03)
    assert.ok(marker(-26).x<-RADIUS-.035)
    for(let tick=-176;tick<=96;tick++){
      if(tick>0)motion.step()
      const p=marker(tick/8)
      const butt=grip.localToWorld(v().fromBufferAttribute(grip.geometry.attributes.position,0))
      length??=butt.distanceTo(p)
      assert.ok(Math.abs(butt.distanceTo(p)-length)<1e-6)
      if(tick!==0){
        // The ball must stay on the free side of the face, even at
        // minimum power as it slows down in the follow-through.
        const normal=v(1,0,0).transformDirection(blade.matrixWorld)
        assert.ok(motion.position.clone().sub(p).dot(normal)>RADIUS,power+' at tick '+tick)
      }
      for(const side of ['L','R']){
        const shoulder=actor.bones['upper'+side].position
        assert.ok(shoulder.distanceTo(actor.bones['hand'+side].position)<.69)
      }
    }
  }
})

test('the putter sole clears the two steep downhill greens during the entire stroke',()=>{
  const actor=model(),r=new Round(),replay=new Replay(r)
  const p=v()
  for(const frame of [4737,19767]){
    replay.seek(frame)
    assert.equal(r.type,'Putt')
    let minimum=Infinity
    for(let i=-88;i<=48;i++){
      const blade=stroke(actor,r.origin,r.aim,r.power,false,i/4)
      const {position}=blade.geometry.attributes
      for(let j=0;j<position.count;j++){
        p.fromBufferAttribute(position,j).applyMatrix4(blade.matrixWorld)
        minimum=Math.min(minimum,p.y-r.course.height(p.x,p.z))
      }
    }
    assert.ok(minimum>.0015,frame+' clearance '+minimum)
  }
})

test('the hands and putter follow the first and last green cameras, including the tap-in',()=>{
  const actor=model(),r=new Round(),replay=new Replay(r)
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [frame,gx,gy,bx,by] of [
    [2380,293,232,319,320],[2398,292,232,318,323],[2408,293,232,318,316],
    [2417,289,226,318,294],[40235,293,230,314,314],[40249,291,226,318,293],
    [40898,294,230,320,316]
  ]){
    replay.seek(frame)
    assert.equal(r.type,'Putt')
    assert.ok(cameraPose(camera,r))
    const part=stroke(actor,r.origin,r.aim,r.power,r.tapIn,r.swingTime*30)
    part.geometry.computeBoundingBox()
    const head=part.localToWorld(part.geometry.boundingBox.getCenter(v()))
    const grip=actor.club.getWorldPosition(v())
    function error(p,x,y){
      p.project(camera)
      return Math.hypot((1+p.x)*320-x,(1-p.y)*180-y)
    }
    assert.ok(error(grip,gx,gy)<6,'grip at '+frame)
    assert.ok(error(head,bx,by)<7,'blade at '+frame)
  }
})
