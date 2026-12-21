import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Line3, PerspectiveCamera, Scene, Vector3 } from 'three'
import { Course } from '../src/game/course.js'
import { clubs } from '../src/game/physics.js'
import { firstReaction, firstReactionCamera, isFirstReaction } from '../src/render/first-reactions.js'
import { Golfer } from '../src/render/golfer.js'

const V=(...xyz)=>new Vector3(...xyz)
const course=new Course(1)
const chip={course,origin:V(56.626,-2.08,-308.167),aim:.6112,club:clubs[12],type:'Chip'}
const putt={course,origin:V(66.949,-1.913,-323.273),aim:-2.9102,club:clubs[13],type:'Putt'}
const rig=JSON.parse(readFileSync(new URL('../public/assets/player.json',import.meta.url)))
const model=new Golfer(new Scene(),{rig,geometry:{}},true)

function sample(r,frame){
  const p=firstReaction(r,frame)
  model.update(r.origin,r.aim,r.club,r.type,0,1,r.origin.y,p)
  const tip=p.grip.clone().addScaledVector(p.shaft,.99*p.shaftLength)
  const butt=p.grip.clone().addScaledVector(p.shaft,-.12*p.shaftLength)
  return {p,tip,butt,b:model.bones}
}

function landmarks(r,frame){
  const {p,tip,b}=sample(r,frame)
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  firstReactionCamera(camera,r,frame)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const project=local=>{
    const q=local.clone().multiply(p.scale).applyQuaternion(model.root.quaternion)
      .add(p.origin).project(camera)
    return [(1+q.x)*320,(1-q.y)*180]
  }
  return {
    cap:project(V(0,.111,.107).applyQuaternion(p.headQ).add(b.head.position)),
    nose:project(V(0,-.004,.125).applyQuaternion(p.headQ).add(b.head.position)),
    logo:project(V(.106,.439,.118).applyQuaternion(p.torsoQ).add(p.pelvis)),
    left:project(b.handL.position),right:project(b.handR.position),tip:project(tip)
  }
}

test('the two reaction cuts include each dissolve but exclude the next shot',()=>{
  for(const f of [undefined,2123.99,2273,2484.99,2600])assert.equal(isFirstReaction(f),false)
  for(const f of [2124,2137,2272.99,2485,2498,2599.99])assert.equal(isFirstReaction(f),true)
})

test('the head rolls down, across and up while the shirt stays in shot',()=>{
  // Cap embroidery, nose and chest badge measured in the 640 x 360 replay.
  for(const [f,cx,cy,nx,ny,sx,sy] of [
    [2137,298,47,307,115,379,265],[2144,293,89,292,157,368,262],
    [2166,312,111,312,171,374,257],[2179,355,100,354,163,400,252],
    [2195,389,70,364,134,401,253],[2205,388,54,366,118,391,259],
    [2220,376,38,359,102,378,265],[2240,302,24,307,90,352,257]
  ]){
    const {cap,nose,logo}=landmarks(chip,f)
    assert.ok(Math.hypot(cap[0]-cx,cap[1]-cy)<7,'cap at '+f)
    assert.ok(Math.hypot(nose[0]-nx,nose[1]-ny)<10,'nose at '+f)
    assert.ok(Math.hypot(logo[0]-sx,logo[1]-sy)<6,'shirt at '+f)
  }
  assert.equal(firstReaction(chip,2208).blink,1)
  assert.equal(firstReaction(chip,2212).blink,0)
  assert.ok(firstReaction(chip,2240).gazePitch>.15)
})

test('the fist pump leads the rise and the putter comes up across the belt',()=>{
  for(const [f,lx,ly,rx,ry] of [
    [2496,372,336,295,351],[2498,384,320,275,305],[2500,396,312,276,247],
    [2518,453,291,246,239],[2529,437,275,227,226],
    [2534,485,284,211,217],[2539,445,346,204,255],[2553,389,338,202,337]
  ]){
    const {left,right}=landmarks(putt,f)
    assert.ok(Math.hypot(left[0]-lx,left[1]-ly)<11,'left hand at '+f)
    assert.ok(Math.hypot(right[0]-rx,right[1]-ry)<12,'right hand at '+f)
  }
  for(const [f,x,y] of [
    [2534,136,303],[2539,150,247],[2545,79,295],[2554,124,284],
    [2559,264,192],[2564,369,229],[2567,414,302],[2576,359,321],[2580,305,314]
  ]){
    const {tip}=landmarks(putt,f)
    assert.ok(Math.hypot(tip[0]-x,tip[1]-y)<13,'putter at '+f)
  }
  assert.ok(firstReaction(putt,2561).leftRelaxAmount>.4)
  assert.equal(firstReaction(putt,2571).leftRelaxAmount,0)
})

test('the hands slide along a rigid club without stretching limbs or jumping at subframes',()=>{
  const near=V()
  for(const [r,from,to] of [[chip,2124,2273],[putt,2485,2600]]){
    let last
    for(let f=from;f<to;f+=.25){
      const {p,b,tip,butt}=sample(r,f)
      const line=new Line3(butt,tip)
      assert.ok(line.closestPointToPoint(b.handL.position,true,near).distanceTo(b.handL.position)<1e-8)
      assert.ok(line.closestPointToPoint(b.handR.position,true,near).distanceTo(b.handR.position)>.10)
      assert.ok(V(0,1,0).applyQuaternion(p.clubQ).distanceTo(p.shaft)<1e-8)
      assert.ok(Math.min(tip.y,butt.y)>.1)
      assert.equal(p.shaftLength,r===chip?.83:.82)
      for(const side of ['L','R']){
        const distance=(a,c)=>b[a+side].position.distanceTo(b[c+side].position)
        assert.ok(distance('upper','hand')<.69)
        assert.ok(Math.abs(distance('upper','lower')-.291)<1e-5)
        assert.ok(Math.abs(distance('thigh','shin')-.439)<1e-5)
        assert.ok(Math.abs(distance('shin','foot')-.464)<1e-5)
      }
      if(last){
        assert.ok(last.tip.distanceTo(tip)<.036)
        assert.ok(last.butt.distanceTo(butt)<.036)
        assert.ok(last.head.angleTo(p.headQ)<.03)
        assert.ok(last.hand.distanceTo(b.handR.position)<.022)
      }
      last={tip,butt,head:p.headQ,hand:b.handR.position.clone()}
    }
  }
})

test('the framing follows a revised lie and replays identically after a seek',()=>{
  for(const [r,f] of [[chip,2172.5],[putt,2558.25]]){
    const at=landmarks(r,f)
    const moved={...r,origin:r.origin.clone().add(V(-1.88,.02,-1.24)),aim:r.aim+.122}
    const adjusted=landmarks(moved,f)
    for(const k of Object.keys(at)){
      assert.ok(Math.hypot(at[k][0]-adjusted[k][0],at[k][1]-adjusted[k][1])<1e-7)
    }
    landmarks(chip,2220)
    assert.deepEqual(landmarks(r,f),at)
  }
})

test('each supporting foot stays planted while the body travels',()=>{
  for(const [r,leg,start,end] of [
    [chip,'footL',2124,2148],[chip,'footR',2148,2172],[chip,'footL',2220,2244],
    [putt,'footL',2514,2544],[putt,'footR',2544,2564],[putt,'footL',2564,2584]
  ]){
    let at
    for(let f=start;f<=end;f+=.5){
      const {p,b}=sample(r,f)
      const foot=b[leg].position.clone().multiply(p.scale).applyQuaternion(model.root.quaternion).add(p.origin)
      at??=foot
      assert.ok(foot.distanceTo(at)<1e-7,leg+' slides at '+f)
    }
  }
})

test('reaction fades encompass the two full-black holds and restore the putt',async()=>{
  const {firstReactionBrightness:fade}=await import('../src/render/first-reactions.js')
  assert.equal(fade(2243),1)
  for(let f=2268;f<=2279;f++)assert.equal(fade(f),0)
  for(let f=2593;f<2600;f++)assert.equal(fade(f),0)
  assert.equal(fade(2276),0)
  assert.ok(fade(2281)>0&&fade(2281)<fade(2294))
  assert.equal(fade(2301),undefined)
  assert.equal(fade(2600),undefined)
  assert.equal(fade(undefined),undefined)
})

test('the centre of the fitted blade follows the first-green close-up during the hand slide',()=>{
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const [f,x,y] of [
    [2534,136,303],[2539,150,247],[2545,79,295],[2554,124,284],
    [2559,264,192],[2564,369,229],[2567,414,302],[2576,359,321],[2580,305,314]
  ]){
    sample(putt,f)
    firstReactionCamera(camera,putt,f)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const blade=model.club.children.find(part=>part.material.customProgramCacheKey()==='putter-head')
    blade.geometry.computeBoundingBox()
    const centre=blade.localToWorld(blade.geometry.boundingBox.getCenter(V())).project(camera)
    assert.ok(Math.hypot((1+centre.x)*320-x,(1-centre.y)*180-y)<6,'blade at '+f)
  }
})
