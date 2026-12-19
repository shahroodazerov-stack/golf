import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Line3, PerspectiveCamera, Scene, Vector3 } from 'three'
import { Course } from '../src/game/course.js'
import { clubs } from '../src/game/physics.js'
import { Golfer } from '../src/render/golfer.js'
import { aceCamera, aceSalute } from '../src/render/turn.js'

const V=(...xyz)=>new Vector3(...xyz)
const r={course:new Course(17),origin:V(0,.054,0),aim:-.000298,club:clubs[8],type:'Full',power:.98}
const rig=JSON.parse(readFileSync(new URL('../public/assets/player.json',import.meta.url)))
const actor=new Golfer(new Scene(),{rig,geometry:{}},true)
const camera=new PerspectiveCamera(36,16/9,.04,3000)
function pose(frame){
  const p=aceSalute(r,frame)
  actor.update(r.origin,r.aim,r.club,r.type,0,r.power,0,p)
  const butt=p.grip.clone().addScaledVector(p.shaft,-.12*p.shaftLength)
  const tip=p.grip.clone().addScaledVector(p.shaft,.99*p.shaftLength)
  const world=v=>v.clone().multiply(p.scale).applyQuaternion(actor.root.quaternion).add(p.origin)
  return {p,b:actor.bones,butt,tip,world}
}
function shot(frame){
  const {p,b,butt,world}=pose(frame)
  aceCamera(camera,r,frame)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  function screen(v){
    const q=v.project(camera)
    return [(1+q.x)*320,(1-q.y)*180]
  }
  return {
    cap:screen(world(V(0,.111,.107).applyQuaternion(p.headQ).add(b.head.position))),
    nose:screen(world(V(0,-.004,.125).applyQuaternion(p.headQ).add(b.head.position))),
    pelvis:screen(world(p.pelvis)),head:screen(world(b.head.position)),
    left:screen(world(b.handL.position)),right:screen(world(b.handR.position)),
    elbowL:screen(world(b.lowerL.position)),elbowR:screen(world(b.lowerR.position)),
    butt:screen(world(butt)),
    rail:screen(V(-.61,1.791,10.178)),edge:screen(V(6.115,1.791,10.178))
  }
}
const near=(a,x,y,tolerance,f)=>assert.ok(Math.hypot(a[0]-x,a[1]-y)<tolerance,'frame '+f)

test('the hands rise through the dissolve and the glove returns above the far shoulder',()=>{
  for(const [f,rx,ry,lx,ly] of [
    [37694,408,291,516,303],[37696,358,262,570,223],[37698,215,188,616,104],
    [37699,154,138,631,50],[37700,114,80,640,7]
  ]){
    const {right,left}=shot(f)
    near(right,rx,ry,10,f)
    near(left,lx,ly,8,f)
  }
  for(const [f,x,y] of [[37834,148,28],[37841,177,36],[37912,172,34],[37921,110,27]]){
    near(shot(f).left,x,y,8,f)
  }
})

test('the ace reaction leans right, looks around and turns to the gallery',()=>{
  // Cap, nose, elbow centres and end of the grip in the 640 x 360 reference.
  for(const [f,cx,cy,nx,ny] of [
    [37704,334,12,329,59],[37737,256,20,244,73],
    [37763,277,19,260,72],[37788,310,27,307,80],[37794,321,12,333,65]
  ]){
    const {cap,nose}=shot(f)
    near(cap,cx,cy,7,f)
    near(nose,nx,ny,11,f)
  }
  for(const [f,rx,ry,lx,ly,bx,by] of [
    [37730,175,71,456,69,603,290],[37735,173,72,433,72,561,296],
    [37758,181,70,413,71,488,303],[37773,160,67,431,64,559,280],
    [37794,104,65,483,85,603,321],[37812,225,100,357,87,512,295],
    [37912,475,121,219,115,313,330],[37921,508,121,174,121,204,333]
  ]){
    const {elbowR,elbowL,butt}=shot(f)
    near(elbowR,rx,ry,13,f)
    near(elbowL,lx,ly,13,f)
    near(butt,bx,by,7,f)
  }
  const lean=shot(37704),turn=shot(37763)
  assert.ok(lean.pelvis[0]-lean.head[0]>53)
  assert.ok(Math.abs(turn.pelvis[0]-turn.head[0])<10)
  assert.equal(aceSalute(r,37704).jawOpen,1)
  assert.equal(aceSalute(r,37714).blink,1)
  assert.ok(aceSalute(r,37794).smile>.5)
})

test('the pan tracks the front rail from the steps past the seated spectators',()=>{
  const early=shot(37734)
  near(early.rail,303,65,5,37734)
  assert.ok(Math.abs(shot(37795).edge[1]-95)<4)
  near(shot(37841).edge,74,120,6,37841)
  shot(37912.5)
  assert.deepEqual(shot(37734),early)
})

test('both arms retain their lengths through the fast lift, turn and return',()=>{
  const near=V()
  let last
  for(let f=37694;f<37922;f+=.25){
    const {p,b,butt,tip,world}=pose(f)
    const line=new Line3(butt,tip)
    for(const side of ['L','R']){
      const shoulder=b['upper'+side].position,elbow=b['lower'+side].position
      const hand=b['hand'+side].position,wrist=hand.clone().lerp(shoulder,.139)
      assert.ok(shoulder.distanceTo(hand)<.685)
      assert.ok(Math.abs(shoulder.distanceTo(elbow)-.291)<1e-6)
      assert.ok(Math.abs(wrist.distanceTo(elbow)-.303)<1e-6)
      assert.ok(Math.abs(b['thigh'+side].position.distanceTo(b['shin'+side].position)-.439)<1e-6)
      assert.ok(Math.abs(b['shin'+side].position.distanceTo(b['foot'+side].position)-.464)<1e-6)
    }
    const left=b.handL.position,right=b.handR.position
    assert.ok(left.distanceTo(p.grip.clone().addScaledVector(p.shaft,.78))<1e-7)
    assert.ok(V(0,1,0).applyQuaternion(p.clubQ).distanceTo(p.shaft)<1e-7)
    assert.ok(line.closestPointToPoint(right,true,near).distanceTo(right)>.24)
    assert.ok(line.closestPointToPoint(b.lowerL.position,true,near).distanceTo(b.lowerL.position)>.10)
    assert.ok(line.closestPointToPoint(b.head.position,true,near).distanceTo(b.head.position)>.39)
    assert.ok(b.shinL.position.distanceTo(b.shinR.position)>.21)
    const footL=world(b.footL.position),footR=world(b.footR.position)
    if(last){
      assert.ok(Math.min(footL.distanceTo(last.footL),footR.distanceTo(last.footR))<1e-8)
      assert.ok(tip.distanceTo(last.tip)<.034)
      assert.ok(butt.distanceTo(last.butt)<.033)
      assert.ok(right.distanceTo(last.right)<.046)
      assert.ok(p.headQ.angleTo(last.head)<.036)
    }
    last={tip,butt,footL,footR,right:right.clone(),head:p.headQ}
  }
})
