import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector4,Line3,PerspectiveCamera,Quaternion,Raycaster,Scene,ShaderLib,Texture,Triangle,Vector3} from 'three'
import {buildPlayer,Golfer} from '../src/render/golfer.js'
import {clubs,RADIUS} from '../src/game/physics.js'
import {Round} from '../src/game/round.js'
import {Replay,shots} from '../src/game/replay.js'
import {openingCamera,walkIn} from '../src/render/opening.js'
import {shotPose,swingPose} from '../src/render/swing.js'
import {BITE} from '../src/render/footwear.js'

const source=new URL('../public/assets/',import.meta.url)
const rig=JSON.parse(readFileSync(new URL('player.json',source)))
const bin=readFileSync(new URL('player.bin',source))
const asset=buildPlayer(rig,bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),new Texture())

test('the fitted crown covers the scalp, including the centre seam at the back',()=>{
  const actor=new Golfer(new Scene(),asset)
  actor.root.updateMatrixWorld(true)
  const cap=actor.bones.head.children.find(c=>c.material.customProgramCacheKey()==='golfer-cap')
  const origin=actor.bones.head.position.clone().add(new Vector3(0,.074,.0035))
  const ray=new Raycaster(),pos=asset.geometry.skin.attributes.position
  let count=0
  for(let i=0;i<pos.count;i++){
    const p=new Vector3().fromBufferAttribute(pos,i)
    if(p.y<origin.y+.002)continue
    ray.set(origin,p.clone().sub(origin).normalize())
    const [hit]=ray.intersectObject(cap,false)
    assert.ok(hit&&hit.distance>origin.distanceTo(p)+.001,'cap clearance at scalp vertex '+i)
    count++
  }
  assert.ok(count>200)
})

test('skin and cloth keep their shaders and exposure across arbitrary pose changes',()=>{
  const actor=new Golfer(new Scene(),asset)
  const origin=new Vector3(),club=clubs[1]
  const pose=swingPose(-1,club,'Normal',1,0)
  const apply=p=>actor.update(origin,0,club,'Normal',-1,1,0,p)
  apply(pose)
  actor.setExposure(1)
  const keys=new Set()
  for(const material of Object.values(actor.materials)){
    const shader={...ShaderLib.standard,uniforms:{}}
    material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.sunlight.value,1)
    assert.match(shader.fragmentShader,/outgoingLight\*=sunlight/)
    assert.match(shader.vertexShader,/rest=position/)
    if(material===actor.materials.polo)assert.equal(shader.uniforms.armRaise.value,material.userData.raised)
    keys.add(material.customProgramCacheKey())
    actor.setExposure(.21)
    assert.equal(shader.uniforms.sunlight.value,.21)
    actor.setExposure(1)
  }
  assert.equal(keys.size,Object.keys(actor.materials).length)
  const left=actor.bones.handL.position.clone()
  const folds=actor.materials.polo.userData.raised.clone()
  const armsUp=swingPose(-1,club,'Normal',1,0)
  armsUp.palm=(sign,palm)=>palm.set(sign*.72,2.1,.16)
  apply(armsUp)
  assert.ok(actor.materials.polo.userData.raised.x>folds.x)
  apply(pose)
  assert.deepEqual(actor.bones.handL.position,left)
  assert.deepEqual(actor.materials.polo.userData.raised,folds)
})

test('both sleeve hems and the arms underneath turn together above the elbow',()=>{
  for(const side of [-1,1])for(const part of ['polo','skin']){
    const {position,skinIndex,skinWeight}=asset.geometry[part].attributes
    const upper=rig.names.indexOf(side>0?'upperL':'upperR')
    const shoulder=new Vector3(...rig.pivots[upper])
    const axis=new Vector3(...rig.pivots[upper+1]).sub(shoulder).normalize()
    let count=0
    for(let i=0;i<position.count;i++){
      const p=new Vector3().fromBufferAttribute(position,i).sub(shoulder)
      const d=p.dot(axis)
      if(d<.165||d>.199||p.addScaledVector(axis,-d).length()>.083)continue
      let attached=0
      for(let j=0;j<4;j++){
        if(skinIndex.getComponent(i,j)===upper)attached+=skinWeight.getComponent(i,j)
      }
      assert.ok(attached>.999,part+' vertex '+i+' drifts at the hem')
      count++
    }
    assert.ok(count>12)
  }
})

test('blinking, opening the jaw and smiling deform the face without moving the head joint',()=>{
  const actor=new Golfer(new Scene(),asset)
  const pose=swingPose(-1,clubs[1],'Normal',1,0)
  const apply=controls=>actor.update(new Vector3(),0,clubs[1],'Normal',-1,1,0,{...pose,...controls})
  apply({})
  const {skin,teeth}=actor.expression
  const p=actor.bones.head.position.clone(),q=actor.bones.head.quaternion.clone()
  const attr=skin.geometry.attributes.position
  function point(x,y,z){
    const target=new Vector3(x,y,z).multiplyScalar(.001).add(actor.bind.head)
    let best=Infinity,id
    for(let i=0;i<attr.count;i++){
      const dist=target.distanceToSquared(new Vector3().fromBufferAttribute(attr,i))
      if(dist<best){best=dist;id=i}
    }
    assert.ok(best<.002**2)
    return ()=>{
      const result=new Vector3().fromBufferAttribute(attr,id)
      for(const [i,weight] of skin.morphTargetInfluences.entries()){
        const delta=skin.geometry.morphAttributes.position[i]
        result.addScaledVector(new Vector3().fromBufferAttribute(delta,id),weight)
      }
      return result
    }
  }
  const upperLid=point(32.3,45.9,100.8),lowerLid=point(32.6,38.2,99.8)
  const top=point(0,-36.7,112.9),bottom=point(0,-36.9,113.2),corner=point(22.5,-34.6,109)
  const neutral=corner()
  assert.ok(upperLid().y-lowerLid().y>.006)
  assert.ok(top().y-bottom().y<.0006)
  const height=upperLid().y
  apply({gazePitch:.18,gazeYaw:-.12})
  assert.ok(upperLid().y>height+.001)
  for(const eye of actor.expression.eyes){
    const look=new Vector3(0,0,1).applyQuaternion(eye.quaternion)
    assert.ok(look.x<-.11&&look.y>.17)
  }
  apply({blink:1,jawOpen:1,gazePitch:.18})
  assert.ok(Math.abs(upperLid().y-lowerLid().y)<.0005)
  assert.ok(Math.abs(top().y-bottom().y-.023)<.002)
  assert.ok(teeth.visible)
  apply({blink:-1,jawOpen:0,smile:2})
  assert.deepEqual(skin.morphTargetInfluences,[0,0,1,0])
  assert.ok(corner().y>neutral.y+.006)
  assert.ok(corner().x>neutral.x)
  assert.deepEqual(actor.bones.head.position,p)
  assert.ok(actor.bones.head.quaternion.equals(q))
  apply({})
  assert.deepEqual(skin.morphTargetInfluences,[0,0,0,0])
  assert.deepEqual(corner(),neutral)
  assert.ok(!teeth.visible)
  for(const eye of actor.expression.eyes)assert.ok(eye.quaternion.equals(new Quaternion()))
})

// Measure the actual metal, including the bent hosel and rounded ends.
function clubClearance(actor,ball){
  const p=new Vector3(),nearest=new Vector3(),triangle=new Triangle()
  let lowest=Infinity,best=Infinity,touch
  for(const part of actor.club.children){
    const {index,attributes:{position}}=part.geometry
    const count=index?.count??position.count
    function point(target,i){
      target.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(part.matrixWorld)
      lowest=Math.min(lowest,target.y)
    }
    for(let k=0;k<count;k+=3){
      point(triangle.a,k)
      point(triangle.b,k+1)
      point(triangle.c,k+2)
      triangle.closestPointToPoint(ball,p)
      const distance=ball.distanceToSquared(p)
      if(distance<best){
        best=distance
        nearest.copy(p)
        touch=part
      }
    }
  }
  return {lowest,nearest,touch}
}

test('the lob wedge touches the bottom half of the ball while its sole clears the turf',()=>{
  const actor=new Golfer(new Scene(),asset)
  // Centre of the ball is the origin in XZ. Apply the measured 60°
  // wedge orientation at impact independently of any animation interpolation.
  const club=clubs[12],ball=new Vector3(0,RADIUS,0)
  const pose=swingPose(0,club,'Chip',.97,RADIUS)
  const chip={
    ...pose,
    grip:new Vector3(.05632655,.7717481,.25657466),
    shaft:new Vector3(-.06965943,-.92530348,.37277478),
    clubQ:new Quaternion(.01093841,.18956108,.9810872,.03761461),
    shaftLength:.80859907,reach:.558
  }
  const full=swingPose(0,club,'Normal',1,RADIUS)
  for(const p of [chip,full,chip]){
    actor.update(ball,Math.PI/2,club,'Chip',0,.97,0,p)
    actor.root.updateMatrixWorld(true)
    const {lowest,nearest}=clubClearance(actor,ball)
    assert.ok(lowest>=0&&lowest<(p===chip?.001:.006))
    assert.ok(Math.abs(nearest.distanceTo(ball)-RADIUS)<.0001)
    assert.ok(nearest.y<RADIUS&&nearest.x<0)
  }
})

test('rolling the wedge in the palm leaves the shaft, joints and later poses unchanged',()=>{
  const actor=new Golfer(new Scene(),asset)
  const club=clubs[12],pose=swingPose(-1,club,'Full',1,RADIUS)
  const apply=clubRoll=>{
    actor.update(new Vector3(0,RADIUS,0),.731,club,'Full',-1,1,0,{...pose,clubRoll})
    actor.root.updateMatrixWorld(true)
  }
  apply()
  const blade=actor.club.children.find(part=>part.material.customProgramCacheKey()==='lob-face')
  const shaft=actor.club.matrixWorld.clone()
  const rest=blade.matrix.clone(),pivot=blade.position.clone()
  const left=actor.bones.handL.matrixWorld.clone(),right=actor.bones.handR.matrixWorld.clone()
  apply(2.68)
  const angle=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),2.68)
  const expected=pivot.applyQuaternion(angle)
  assert.ok(blade.position.distanceTo(expected)<1e-8)
  assert.ok(!blade.matrix.equals(rest))
  assert.ok(actor.club.matrixWorld.equals(shaft))
  assert.ok(left.equals(actor.bones.handL.matrixWorld))
  assert.ok(right.equals(actor.bones.handR.matrixWorld))
  apply(-1)
  apply()
  assert.ok(blade.matrix.equals(rest))
})

test('the grips follow the handle, remove the glove for putting and release independently',()=>{
  const actor=new Golfer(new Scene(),asset)
  const {L:left,R:right}=actor.hands
  const ball=new Vector3(0,RADIUS,0)
  const apply=(id,controls={})=>{
    const club=clubs[id],type=id===13?'Putt':'Normal'
    const pose=swingPose(-1,club,type,.8,RADIUS)
    actor.update(ball,Math.PI/2,club,type,-1,.8,0,{...pose,...controls})
    actor.root.updateMatrixWorld(true)
  }
  apply(12)
  assert.ok(left.glove.visible&&left.band.visible)
  assert.ok(!left.palm.visible&&!left.bareWrist.visible)
  for(const hand of [left,right]){
    const center=hand.closed.getWorldPosition(new Vector3())
    actor.club.worldToLocal(center)
    assert.ok(Math.hypot(center.x,center.z)<1e-6)
    assert.deepEqual(hand.palm.morphTargetInfluences,[0,0,0,0])
  }
  apply(13,{relaxed:true})
  assert.ok(!left.glove.visible&&!left.band.visible)
  assert.ok(left.palm.visible&&left.bareWrist.visible)
  const pose=right.bone.matrixWorld.clone()
  assert.deepEqual(right.palm.morphTargetInfluences,[0,0,1,0])
  assert.deepEqual(left.palm.morphTargetInfluences,[0,0,0,0])
  apply(13,{relaxed:true,relaxAmount:0,leftRelaxAmount:.5})
  assert.deepEqual(right.palm.morphTargetInfluences,[0,0,0,0])
  assert.deepEqual(left.palm.morphTargetInfluences,[.5,.5,0,0])
  assert.ok(right.bone.matrixWorld.equals(pose))
  apply(13,{retrieved:true,ballHand:'handL'})
  assert.ok(left.carry.visible&&!left.closed.visible)
  apply(12)
  assert.ok(!left.carry.visible&&left.closed.visible&&left.glove.visible)
  assert.deepEqual(left.glove.morphTargetInfluences,[0,0,0,0])
  const {skinIndex}=asset.geometry.skin.attributes
  for(const hand of ['handL','handR']){
    assert.ok(!skinIndex.array.includes(rig.names.indexOf(hand)))
  }
})

test('the right hand opens continuously when it comes off the wedge',()=>{
  const actor=new Golfer(new Scene(),asset)
  const right=actor.hands.R
  const club=clubs[11],origin=new Vector3(0,RADIUS,0)
  let previous
  for(let frame=104;frame<=121;frame+=.125){
    actor.update(origin,Math.PI/2,club,'Full',frame/30,1,0)
    if(previous)assert.ok(previous.angleTo(right.closed.quaternion)<.21)
    previous=right.closed.quaternion.clone()
  }
  assert.deepEqual(right.palm.morphTargetInfluences,[0,0,1,0])
})

test('the cleats sink until the sole rests on a slope, through address, lift and release',()=>{
  const actor=new Golfer(new Scene(),asset)
  const course={height:(x,z)=>.041*x-.057*z+.89}
  const club=clubs[11],origin=new Vector3(-4,0,31)
  const y=course.height(origin.x,origin.z)
  origin.y=y+RADIUS
  const clearance=(side,name)=>{
    const part=actor.bones['foot'+side].getObjectByName(name)
    const position=part.geometry.attributes.position
    const p=new Vector3()
    let gap=Infinity
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(part.matrixWorld)
      gap=Math.min(gap,p.y-course.height(p.x,p.z))
    }
    return gap
  }
  const apply=(heel,step)=>{
    const pose=swingPose(-1,club,'Full',1,RADIUS)
    actor.update(origin,.73,club,'Full',-1,1,y,{...pose,heel,step},course)
    actor.root.updateMatrixWorld(true)
  }
  for(const heel of [0,.12,.42,.8,1]){
    apply(heel)
    for(const side of ['L','R']){
      const leather=clearance(side,'leather'),sole=clearance(side,'sole'),studs=clearance(side,'cleats')
      assert.ok(leather>0,`leather ${leather}`)
      const depth=-Math.min(sole,studs)
      assert.ok(depth<BITE+.0001&&depth>BITE*.3,`depth ${depth}`)
      if(!heel){
        assert.ok(Math.abs(studs+BITE)<.0001)
        assert.ok(Math.abs(sole)<.0016,`sole ${sole}`)
      }
    }
  }
  apply(0,(sign,ankle)=>{if(sign<0)ankle.y+=.096})
  assert.ok(clearance('R','cleats')>.084-BITE)
  assert.ok(Math.abs(clearance('L','cleats')+BITE)<.0001)
})

test('bent wrists join their forearms and palms without changing when seeking back',()=>{
  const actor=new Golfer(new Scene(),asset)
  const apply=t=>actor.update(new Vector3(0,RADIUS,0),Math.PI/2,clubs[11],'Full',t/30,1,0)
  apply(-18)
  const pose=actor.hands.L.band.geometry.attributes.position.array.slice()
  const p=new Vector3(),n=new Vector3()
  for(const frame of [-18,-3,0,3,18,105,112,118]){
    apply(frame)
    for(const side of ['L','R']){
      const hand=actor.hands[side]
      const part=side==='L'?hand.band:hand.bareWrist
      const {position,normal}=part.geometry.attributes
      // Sample the actual moving pad, whose centre is offset from the
      // hand joint to leave space for the shaft in a closed grip.
      const samples=[]
      for(let i=0;i<hand.palm.geometry.attributes.position.count;i+=4){
        const pt=hand.palm.getVertexPosition(i,new Vector3())
        pt.applyQuaternion(hand.closed.quaternion).add(hand.closed.position)
        pt.applyQuaternion(hand.bone.quaternion).add(hand.bone.position)
        samples.push(pt)
      }
      let nearest=Infinity
      for(let i=0;i<position.count;i++){
        p.fromBufferAttribute(position,i)
        n.fromBufferAttribute(normal,i)
        assert.ok(Math.abs(n.lengthSq()-1)<.0001)
        for(const point of samples)nearest=Math.min(nearest,p.distanceToSquared(point))
      }
      assert.ok(nearest<.006**2)
    }
  }
  apply(-18)
  assert.deepEqual(actor.hands.L.band.geometry.attributes.position.array,pose)
})

test('the V opens into the real neckline and the placket covers the lower edge',()=>{
  const actor=new Golfer(new Scene(),asset)
  actor.root.updateMatrixWorld(true)
  const {skin,polo}=actor.materials
  const front=(x,y)=>{
    const ray=new Raycaster(new Vector3(x,y,.25),new Vector3(0,0,-1))
    const [hit]=ray.intersectObject(actor.root,true)
    assert.ok(hit&&hit.point.z>.072)
    return hit.object.material
  }
  assert.equal(front(0,1.49),polo)
  assert.equal(front(0,1.51),skin)
  for(const side of [-1,1]){
    assert.equal(front(side*.01,1.525),skin)
    assert.equal(front(side*.034,1.51),polo)
  }
})

test('the gloved hand turns about the shaft while the blade and free hand keep their poses',()=>{
  const actor=new Golfer(new Scene(),asset)
  const club=clubs[12],pose=swingPose(-1,club,'Full',1,RADIUS)
  const apply=leftGripRoll=>{
    actor.update(new Vector3(),0,club,'Full',0,1,0,{...pose,leftGripRoll,clubRoll:2.68})
    actor.root.updateMatrixWorld(true)
  }
  apply()
  const blade=actor.club.children.find(part=>part.material.customProgramCacheKey()==='lob-face')
  const rest=blade.matrixWorld.clone(),free=actor.hands.R.palm.matrixWorld.clone()
  const left=actor.hands.L.glove
  const grip=left.matrixWorld.clone(),origin=left.getWorldPosition(new Vector3())
  apply(-1.87)
  assert.ok(!grip.equals(left.matrixWorld))
  assert.ok(origin.distanceTo(left.getWorldPosition(new Vector3()))<1e-7)
  assert.ok(rest.equals(blade.matrixWorld))
  assert.ok(free.equals(actor.hands.R.palm.matrixWorld))
  apply()
  assert.ok(grip.equals(left.matrixWorld))
})

// The two skins share their points, so no light can show between them however
// the wrist bends.
test('the skin of the wrist starts from the last ring of the forearm',()=>{
  const actor=new Golfer(new Scene(),asset),a=new Vector3(),b=new Vector3()
  const arm=actor.root.children.find(m=>m.isSkinnedMesh&&m.geometry===asset.geometry.skin)
  const used=[...new Set(arm.geometry.index.array)]
  for(const frame of [-30,-18,-6,0,8,18,60,105]){
    actor.update(new Vector3(0,RADIUS,0),Math.PI/2,clubs[11],'Full',frame/30,1,0)
    actor.root.updateMatrixWorld(true)
    for(const side of ['L','R']){
      const {position}=actor.hands[side][side==='L'?'band':'bareWrist'].geometry.attributes
      a.fromBufferAttribute(position,0)
      const near=used.map(i=>arm.getVertexPosition(i,new Vector3())).filter(p=>p.distanceTo(a)<.07)
      assert.ok(near.length>40)
      for(let i=0;i<=20;i++){
        b.fromBufferAttribute(position,i)
        assert.ok(Math.min(...near.map(p=>p.distanceTo(b)))<1e-5,side+' at '+frame)
      }
    }
  }
})

test('a shrug shifts the sleeve pivots while preserving the authored grip and head',()=>{
  const actor=new Golfer(new Scene(),asset)
  const club=clubs[12],pose=swingPose(-1,club,'Full',1,RADIUS)
  const apply=shoulder=>{
    actor.update(new Vector3(),0,club,'Full',0,1,0,{...pose,shoulder})
    actor.root.updateMatrixWorld(true)
  }
  apply()
  const {upperL,upperR,handL,head}=actor.bones
  const a=upperL.position.clone(),b=upperR.position.clone()
  const palm=handL.matrixWorld.clone(),look=head.matrixWorld.clone()
  const offset=sign=>new Vector3(-.01*sign,.05,.005).applyQuaternion(pose.torsoQ)
  apply((sign,joint)=>joint.add(offset(sign)))
  assert.ok(upperL.position.distanceTo(a.clone().add(offset(1)))<1e-7)
  assert.ok(upperR.position.distanceTo(b.clone().add(offset(-1)))<1e-7)
  assert.ok(handL.matrixWorld.equals(palm)&&head.matrixWorld.equals(look))
  apply()
  assert.ok(upperL.position.equals(a)&&upperR.position.equals(b))
})

test('the lead fingers tighten around steel below the rubber grip and reopen for the slide',()=>{
  const actor=new Golfer(new Scene(),asset)
  const {L:hand}=actor.hands
  for(const id of [12,13]){
    const club=clubs[id],type=id===13?'Putt':'Full'
    const pose=swingPose(-1,club,type,1,RADIUS)
    const body=id===13?hand.palm:hand.glove
    function gap(slide,leftRelaxAmount=0){
      const palm=(sign,p)=>{if(sign>0)p.copy(pose.grip).addScaledVector(pose.shaft,slide)}
      actor.update(new Vector3(),0,club,type,0,1,0,{...pose,palm,leftRelaxAmount})
      actor.root.updateMatrixWorld(true)
      const start=hand.bone.localToWorld(new Vector3(0,.01,0))
      const direction=new Vector3(0,0,-1).transformDirection(body.matrixWorld)
      return new Raycaster(start,direction).intersectObject(body,false)[0]?.distance??Infinity
    }
    const handle=gap(0),shaft=gap(.42)
    assert.ok(handle>.011&&handle<.014)
    assert.ok(shaft>.003&&shaft<.005)
    assert.ok(gap(.16)>shaft&&gap(.16)<handle)
    assert.ok(gap(.42,.4)>handle)
    assert.equal(gap(0),handle)
  }
})

test('raising either arm supports its shoulder while the collar and sleeve hem stay in place',()=>{
  const actor=new Golfer(new Scene(),asset)
  const club=clubs[12],pose=swingPose(-1,club,'Full',1,RADIUS)
  pose.torsoQ.identity()
  const apply=side=>{
    const palm=(sign,p)=>p.set(sign*(side===sign?.632:.226),side===sign?1.99:.758,.025)
    actor.update(new Vector3(),0,club,'Full',0,1,0,{...pose,palm})
  }
  apply(0)
  assert.deepEqual(actor.yoke.slice(0,2),[0,0])
  const {attributes:{position},morphAttributes:{position:deltas}}=asset.geometry.polo
  for(const side of [1,-1]){
    apply(side)
    assert.deepEqual(actor.yoke.slice(0,2),side>0?[1,0]:[0,1])
    const delta=deltas[side>0?0:1]
    let peak=0
    for(let i=0;i<position.count;i++){
      const x=side*position.getX(i),y=position.getY(i)
      const lift=new Vector3().fromBufferAttribute(delta,i)
      if(x<.078||y<1.331||x>.31)assert.equal(lift.lengthSq(),0)
      peak=Math.max(peak,lift.y)
    }
    assert.ok(peak>.035&&peak<.06)
  }
  apply(0)
  assert.deepEqual(actor.yoke.slice(0,2),[0,0])
})

test('the putter stays square above the turf and meets the equator of the ball',()=>{
  const actor=new Golfer(new Scene(),asset)
  const ball=new Vector3(0,RADIUS,0),club=clubs[13]
  function apply(pose){
    actor.update(ball,Math.PI/2,club,'Putt',0,.64,0,pose)
    actor.root.updateMatrixWorld(true)
    return actor.club.children.find(part=>part.material.customProgramCacheKey()==='putter-head')
  }
  for(const tapIn of [false,true]){
    for(const frame of [-30,-9,-3,-1,0,1,2,6,9]){
      const pose=swingPose(frame/30,club,'Putt',.64,RADIUS,tapIn)
      const blade=apply(pose)
      const face=new Vector3(1,0,0).applyQuaternion(blade.quaternion).applyQuaternion(actor.club.quaternion)
      const target=new Vector3(1,0,0).addScaledVector(pose.shaft,-pose.shaft.x).normalize()
      assert.ok(face.dot(target)>.99999)
      const {lowest,nearest,touch}=clubClearance(actor,ball)
      assert.ok(lowest>0)
      if(frame<=0)assert.ok(nearest.distanceTo(ball)>=RADIUS-1e-7)
      if(frame===0){
        assert.equal(touch,blade)
        assert.ok(nearest.distanceTo(new Vector3(-RADIUS,RADIUS,0))<1e-7)
      }
    }
    const carry=swingPose(0,club,'Putt',.64,RADIUS)
    carry.clubQ=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),1.3)
    const head=apply(carry)
    assert.deepEqual(head.position,new Vector3(-.005,.99,0))
    assert.ok(head.quaternion.equals(new Quaternion()))
    head.geometry.computeBoundingBox()
    assert.ok(Math.abs(head.geometry.boundingBox.getSize(new Vector3()).z-.102)<1e-6)
  }
})

test('the three-wood meets the ball on its lofted face on both the tee and fairway',()=>{
  const actor=new Golfer(new Scene(),asset)
  const club=clubs[1]
  const tee=[RADIUS+.033,.9561168363411078,
    new Quaternion(.9344684221451339,-.034253491727121804,.012981821405968496,.3541566583181339)]
  const fairway=[RADIUS,.9836164679951889,
    new Quaternion(.9387899686140017,-.033447342848005074,.012207807173797073,.3426450634842668)]
  const loft=14*Math.PI/180
  for(const [h,shaftLength,rotation] of [tee,fairway,tee]){
    const ball=new Vector3(0,h,0)
    const pose=swingPose(0,club,'Full',.97,h)
    const grip=new Vector3(.07,.774,.308)
    const shaft=new Vector3(0,1,0).applyQuaternion(rotation)
    for(const clubQ of [rotation,undefined,rotation]){
      actor.update(ball,Math.PI/2,club,'Full',0,.97,0,{...pose,grip,shaft,shaftLength,clubQ})
      actor.root.updateMatrixWorld(true)
      const {lowest,nearest,touch}=clubClearance(actor,ball)
      const expected=ball.clone().addScaledVector(new Vector3(Math.cos(loft),Math.sin(loft),0),-RADIUS)
      assert.equal(touch.material.customProgramCacheKey(),'wood-face')
      assert.ok(nearest.distanceTo(expected)<.00001)
      assert.ok(h===RADIUS?lowest>0&&lowest<.003:lowest>.015&&lowest<.026)
      const tip=actor.club.localToWorld(new Vector3(0,1,0))
      assert.ok(tip.distanceTo(ball)<1e-7)
    }
  }
})

test('one rigid three-wood stays in the hands from inspection through both strikes',()=>{
  const actor=new Golfer(new Scene(),asset)
  const r=new Round(),camera=new PerspectiveCamera(36,16/9,.04,3000)
  new Replay(r).seek(30)
  let span
  const check=(f,twoHands=true)=>{
    actor.root.updateMatrixWorld(true)
    const [grip,,shell,face]=actor.club.children
    const point=(part,i)=>new Vector3().fromBufferAttribute(part.geometry.attributes.position,i).applyMatrix4(part.matrixWorld)
    const shaft=new Line3(point(grip,0),point(grip,grip.geometry.attributes.position.count-1))
    const length=shaft.start.distanceTo(point(face,(face.geometry.attributes.position.count-1)/2))
    span??=length
    assert.ok(Math.abs(length-span)<1e-6,'span at '+f)
    assert.ok(Math.abs(shaft.distance()-.272)<1e-6)
    for(const hand of twoHands?['L','R']:['R']){
      const socket=actor.hands[hand].closed.getWorldPosition(new Vector3())
      const nearest=shaft.closestPointToPoint(socket,true,new Vector3())
      assert.ok(nearest.distanceTo(socket)<1e-6,'hand '+hand+' at '+f)
    }
    return shell
  }
  // Use the actual head, including the changing scale of the player,
  // in addition to the authored grip-to-ball ray in arrival.test.js.
  for(const [f,x,y] of [[26,304,296],[72,296,277],[92,296,182],[108,305,222],
    [124,352,247],[132,342,264],[140,318,294],[160,316,295],[177,316,295]]){
    const pose=walkIn(r,f)
    actor.update(r.origin,r.aim,r.club,r.type,0,r.power,0,pose)
    const shell=check(f,f>=85)
    openingCamera(camera,f)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    shell.geometry.computeBoundingBox()
    const centre=shell.localToWorld(shell.geometry.boundingBox.getCenter(new Vector3())).project(camera)
    assert.ok(Math.hypot(320*(centre.x+1)-x,180*(1-centre.y)-y)<6,'head at '+f)
  }
  for(const h of [RADIUS,RADIUS+.033]){
    const ball=new Vector3(0,h,0)
    for(const f of [-30,-21,-14,-10,-5,-.5,0,.1,.5,1.4,4,8,14,31,89]){
      actor.update(ball,Math.PI/2,clubs[1],'Full',f/30,1,0)
      check(f)
      if(f!==-30)continue
      const {nearest,lowest}=clubClearance(actor,ball)
      assert.ok(nearest.distanceTo(ball)>RADIUS+.0015&&lowest>.002)
    }
  }
})

test('both three-woods on 14 clear the actual grade from address to impact',()=>{
  const r=new Round(),actor=new Golfer(new Scene(),asset),replay=new Replay(r)
  const p=new Vector3()
  for(const [frame,lie,address,sole,loft,yaw] of [
    [29428,'Tee Box',21.33,22.24,12.64,.4363],
    [30048,'Fairway',4.14,.927,14.56,1.289]
  ]){
    replay.seek(frame)
    assert.equal(r.club.index,1)
    assert.equal(r.lie,lie)
    const ground=r.course.height(r.origin.x,r.origin.z)
    const gap=t=>{
      const pose=shotPose(r,t,ground)
      actor.update(r.origin,r.aim,r.club,r.type,t,r.power,ground,pose,r.course)
      actor.root.updateMatrixWorld(true)
      let lowest=Infinity
      for(const part of actor.club.children.slice(-2)){
        const {position}=part.geometry.attributes
        for(let j=0;j<position.count;j++){
          p.fromBufferAttribute(position,j).applyMatrix4(part.matrixWorld)
          lowest=Math.min(lowest,p.y-r.course.height(p.x,p.z))
        }
      }
      return lowest*1000
    }
    assert.ok(Math.abs(gap(-1)-address)<.06)
    assert.ok(clubClearance(actor,r.origin).nearest.distanceTo(r.origin)>RADIUS+.0015)
    let minimum=Infinity
    for(let i=-5;i<=15;i++)minimum=Math.min(minimum,gap(i/3000))
    assert.ok(Math.abs(minimum-sole)<.06)
    gap(0)
    const {nearest,touch}=clubClearance(actor,r.origin)
    assert.equal(touch.material.customProgramCacheKey(),'wood-face')
    const face=r.origin.clone().sub(nearest)
    assert.ok(Math.abs(face.length()-RADIUS)<1e-6)
    assert.ok(Math.abs(Math.asin(face.normalize().y)*180/Math.PI-loft)<.02)
    assert.ok(Math.abs((Math.atan2(face.x,-face.z)-r.aim)*180/Math.PI-yaw)<.005)
  }
})

test('the driver head is rigid and the same lofted face meets the tee and fairway strikes',()=>{
  const actor=new Golfer(new Scene(),asset)
  const club=clubs[0]
  const apply=(f,h)=>{
    const ball=new Vector3(0,h,0)
    actor.update(ball,Math.PI/2,club,'Full',f/30,1,0)
    actor.root.updateMatrixWorld(true)
    return ball
  }
  const byName=name=>actor.club.children.find(part=>part.material.customProgramCacheKey()===name)
  const point=(part,index)=>new Vector3().fromBufferAttribute(part.geometry.attributes.position,index).applyMatrix4(part.matrixWorld)
  let span
  for(const h of [RADIUS+.033,RADIUS,RADIUS+.033]){
    const ball=apply(0,h)
    const {nearest,touch,lowest}=clubClearance(actor,ball)
    const loft=(10.5*Math.PI/180)-(h===RADIUS?Math.atan(.015/.255):0)
    const expected=ball.clone().addScaledVector(new Vector3(Math.cos(loft),Math.sin(loft),0),-RADIUS)
    assert.equal(touch,byName('wood-face'))
    assert.ok(nearest.distanceTo(expected)<.0001)
    assert.ok(h===RADIUS?lowest>.002&&lowest<.004:lowest>.018&&lowest<.023)
    const grip=byName('club-grip'),crown=byName('driver-crown')
    for(const frame of [-30,-25,-17,-11,-6,-1,-.5,0,.05,1,3,10,25,91,-30]){
      apply(frame,h)
      const d=point(grip,0).distanceTo(point(crown,200))
      span??=d
      assert.ok(Math.abs(d-span)<1e-6)
    }
    const address=clubClearance(actor,ball)
    assert.ok(address.lowest>0)
    assert.ok(address.nearest.distanceTo(ball)>RADIUS+.002)
    // Sweep the actual shell, including the trailing edge after contact.
    const p=new Vector3(),positions=crown.geometry.attributes.position
    for(const [a,b,step] of [[-25.125,-20,.125],[-.4,.4,.0125]]){
      for(let t=a;t<b;t+=step){
        apply(t,h)
        let min=Infinity
        for(let i=0;i<positions.count;i++){
          p.fromBufferAttribute(positions,i).applyMatrix4(crown.matrixWorld)
          min=Math.min(min,p.y)
        }
        assert.ok(min>0,'sole at '+t+' on ball height '+h+' cleared '+min)
      }
    }
  }
})

test('each iron delivers its own loft and a descending strike on both flat lies',()=>{
  const actor=new Golfer(new Scene(),asset)
  const delivered=[18,20,22.5,25,28,31,34,37,41,48]
  const point=(part,i)=>new Vector3().fromBufferAttribute(part.geometry.attributes.position,i)
    .applyMatrix4(part.matrixWorld)
  for(const h of [RADIUS,RADIUS+.033]){
    const ball=new Vector3(0,h,0)
    let previousSpeed=Infinity
    for(const [i,degrees] of delivered.entries()){
      const club=clubs[i+2]
      function apply(frame,power=1){
        actor.update(ball,Math.PI/2,club,'Full',frame/30,power,0)
        actor.root.updateMatrixWorld(true)
      }
      apply(-30)
      const rest=clubClearance(actor,ball)
      assert.ok(rest.lowest>0&&rest.nearest.distanceTo(ball)>RADIUS+.002,club.name)
      apply(0)
      const {nearest,touch,lowest}=clubClearance(actor,ball)
      const loft=degrees*Math.PI/180
      const expected=ball.clone().addScaledVector(new Vector3(Math.cos(loft),Math.sin(loft),0),-RADIUS)
      assert.equal(touch.material.customProgramCacheKey(),'iron-face')
      assert.ok(nearest.distanceTo(expected)<.00001,club.name)
      assert.ok(lowest>0&&lowest<h-RADIUS+.004)
      const grip=actor.club.children.find(part=>part.material.customProgramCacheKey()==='club-grip')
      const span=()=>point(grip,0).distanceTo(point(touch,200))
      const length=span()
      const marker=touch.worldToLocal(nearest)
      for(const frame of [-13,-7,-1,5,15,45]){
        apply(frame)
        assert.ok(Math.abs(span()-length)<1e-6,club.name)
      }
      // Track the point on the actual face, including wrist roll, on
      // either side of impact. A weaker input should slow the delivery.
      function velocity(power){
        apply(-.001,power)
        const start=touch.localToWorld(marker.clone())
        apply(.001,power)
        return touch.localToWorld(marker.clone()).sub(start).multiplyScalar(30/.002)
      }
      const full=velocity(1),partial=velocity(.45)
      assert.ok(full.x>32&&full.x<44&&full.x<previousSpeed,club.name)
      assert.ok(full.y<-.4&&full.y>-1.5&&Math.abs(full.z)<.25,club.name)
      assert.ok(partial.x>full.x*.68&&partial.x<full.x*.82,club.name)
      previousSpeed=full.x
    }
  }
})

test('the post-round lobby carries the fitted driver through the last replay frame',async()=>{
  const {PerspectiveCamera,Line3}=await import('three')
  const {Clubhouse}=await import('../src/render/clubhouse.js')
  const {broadcastAt}=await import('../src/game/broadcast.js')
  // Exercise the real room update without loading its garden textures.
  const room=Object.create(Clubhouse.prototype)
  const actor=room.actor=new Golfer(new Scene(),asset)
  const camera=new PerspectiveCamera(36,16/9,.04,3000)
  for(const frame of [41841,41842,41852,41888,41935,41842]){
    room.update(camera,broadcastAt(frame))
    assert.equal(actor.root.visible,frame>=41842)
    if(!actor.root.visible)continue
    actor.root.updateMatrixWorld(true)
    const find=name=>actor.club.children.find(part=>part.material.customProgramCacheKey()===name+'-exposed')
    assert.ok(find('driver-crown').visible&&find('wood-face').visible)
    // Recover the shaft axis from opposite vertices on its end rings.
    const shaft=find('wood-shaft'),attr=shaft.geometry.attributes.position
    const point=i=>new Vector3().fromBufferAttribute(attr,i).applyMatrix4(shaft.matrixWorld)
    const centre=i=>point(i).lerp(point(i+14),.5)
    const line=new Line3(centre(0),centre(attr.count-29))
    const palm=actor.hands.L.closed.getWorldPosition(new Vector3())
    const nearest=line.closestPointToPoint(palm,true,new Vector3())
    assert.ok(palm.distanceTo(nearest)<.0001)
    assert.ok(Math.abs(line.end.distanceTo(palm)-.365)<.001)
  }
})

test('one rigid lob wedge presents four distinct lofts without changing the grip or head',()=>{
  const actor=new Golfer(new Scene(),asset)
  let face,span
  const point=(part,i)=>new Vector3().fromBufferAttribute(part.geometry.attributes.position,i)
    .applyMatrix4(part.matrixWorld)
  for(const h of [RADIUS,RADIUS+.033]){
    const ball=new Vector3(0,h,0)
    for(const [type,loft,speed] of [
      ['Full',52.4,32.45],['Chip',60,12.84],['Pitch',54.7,24.13],['Splash',61.2,19.45]
    ]){
      function apply(frame,power=1){
        actor.update(ball,Math.PI/2,clubs[12],type,frame/30,power,0)
        actor.root.updateMatrixWorld(true)
      }
      apply(-22)
      const rest=clubClearance(actor,ball)
      assert.ok(rest.lowest>0&&rest.nearest.distanceTo(ball)>RADIUS+.002,type)
      apply(0)
      const {nearest,touch,lowest}=clubClearance(actor,ball)
      face??=touch
      assert.equal(touch.material.customProgramCacheKey(),'lob-face')
      assert.equal(touch,face)
      const angle=loft*Math.PI/180
      const expected=ball.clone().addScaledVector(new Vector3(Math.cos(angle),Math.sin(angle),0),-RADIUS)
      assert.ok(nearest.distanceTo(expected)<.00001,type)
      assert.ok(lowest>0&&lowest<h-RADIUS+.004,type)
      const marker=face.worldToLocal(nearest)
      const grip=actor.club.children.find(part=>part.material.customProgramCacheKey()==='club-grip')
      for(const frame of [-12,-5,-1,0,.5,5,11,39,80]){
        apply(frame)
        const length=point(grip,0).distanceTo(point(face,200))
        span??=length
        assert.ok(Math.abs(length-span)<1e-6,type)
      }
      function velocity(power){
        apply(-.001,power)
        const start=face.localToWorld(marker.clone())
        apply(.001,power)
        return face.localToWorld(marker.clone()).sub(start).multiplyScalar(30/.002)
      }
      const full=velocity(1),partial=velocity(.45)
      assert.ok(Math.abs(full.x-speed)<.1&&Math.abs(full.z)<.42,type)
      assert.ok(full.y<0&&full.y>-1.2,type)
      assert.ok(partial.x>full.x*.68&&partial.x<full.x*.82,type)
    }
  }
})

test('the pitching wedge delivers the measured strike from the ninth bank and clears an open sole',()=>{
  const r=new Round(),replay=new Replay(r)
  const actor=new Golfer(new Scene(),asset)
  replay.seek(19068)
  const {origin,aim,club,type,power,course,predicted}=r
  const ground=course.height(origin.x,origin.z)
  const down=new Vector3(Math.sin(aim),0,-Math.cos(aim))
  const at=t=>{
    const p=swingPose(t,club,type,power,origin.y-ground,false,
      predicted.launchSpeed,predicted.launchLoft,predicted.launchYaw)
    actor.update(origin,aim,club,type,t,power,ground,p,course)
    actor.root.updateMatrixWorld(true)
  }
  at(0)
  const {touch,nearest}=clubClearance(actor,origin)
  assert.equal(touch.material.customProgramCacheKey(),'iron-face')
  const normal=origin.clone().sub(nearest)
  assert.ok(Math.abs(normal.length()-RADIUS)<.00001)
  assert.ok(Math.abs(Math.asin(normal.normalize().y)-predicted.launchLoft)<.0001)
  const marker=touch.worldToLocal(nearest)
  at(-1e-6)
  const start=touch.localToWorld(marker.clone())
  at(1e-6)
  const velocity=touch.localToWorld(marker).sub(start).divideScalar(2e-6)
  assert.ok(velocity.dot(down)>36&&velocity.dot(down)<39)
  assert.ok(velocity.y<-.3&&velocity.y>-2.5)
  const point=new Vector3()
  for(const tick of [-132,-130,-128,-2,-1,0,1,2]){
    at(tick/240)
    for(const part of actor.club.children.slice(-2)){
      const pos=part.geometry.attributes.position
      for(let i=0;i<pos.count;i++){
        point.fromBufferAttribute(pos,i).applyMatrix4(part.matrixWorld)
        assert.ok(point.y>course.height(point.x,point.z))
      }
    }
  }
  // Stress both edges of the toe grind with a partly open face
  // and a slow swing, and check the delivered face normal.
  const ball=new Vector3(0,RADIUS,0)
  for(const [speed,strength,degrees,turn] of [[7,.08,51,12],[20,.38,47,-18],[39,.96,27,17]]){
    const loft=degrees*Math.PI/180,yaw=turn*Math.PI/180
    for(const tick of [-2,-1,0,1,2]){
      const t=tick/480
      const p=swingPose(t,club,type,strength,RADIUS,false,speed,loft,yaw)
      actor.update(ball,Math.PI/2,club,type,t,strength,0,p)
      actor.root.updateMatrixWorld(true)
      const {nearest,lowest}=clubClearance(actor,ball)
      assert.ok(lowest>.0002)
      if(tick===0){
        const d=ball.clone().sub(nearest)
        assert.ok(Math.abs(d.length()-RADIUS)<.00001)
        assert.ok(Math.abs(Math.atan2(d.z,d.x)-yaw)<.0001)
        assert.ok(Math.abs(Math.asin(d.normalize().y)-loft)<.0001)
      }
    }
  }
})

test('the teed club presents the fitted face and clears the grass on each recorded launch',()=>{
  const r=new Round(),replay=new Replay(r)
  const actor=new Golfer(new Scene(),asset)
  const ball=new Vector3(0,RADIUS+.033,0)
  // Fitted loft in degrees and speed at the point of contact in m/s.
  // These are estimates from the launch, not launch monitor readings.
  for(const [index,angle,speed,yaw=0] of [
    [0,10.99,46.57,.0876],[4,7.55,51.75],[10,25.25,48.66],[13,5.57,51.80],
    [17,22.48,42.07],[19,13.98,52.86],[22,55.40,31.05],[25,12.41,46.09],
    [29,15.70,57.08],[34,10.20,53.90,-1.3331],[37,8.37,53.50],[41,29.39,42.79],
    [44,12.29,57.48,2.327],[48,12.64,48.96,.4361],[53,14.56,55.35,1.361],[57,10.76,46.75],
    [61,25.71,38.63,-1.524],[62,13.63,54,1.155]
  ]){
    replay.seek(Math.floor(shots[index].contact))
    assert.equal(r.lie,'Tee Box')
    const {club,power,predicted:{launchSpeed,launchLoft,launchYaw}}=r
    const at=t=>{
      const p=swingPose(t,club,'Full',power,ball.y,false,launchSpeed,launchLoft,launchYaw)
      actor.update(ball,Math.PI/2,club,'Full',t,power,0,p)
      actor.root.updateMatrixWorld(true)
    }
    at(0)
    const {nearest,touch,lowest}=clubClearance(actor,ball)
    const offset=ball.clone().sub(nearest)
    assert.match(touch.material.customProgramCacheKey(),/-face$/)
    assert.ok(Math.abs(offset.length()-RADIUS)<.00001)
    assert.ok(Math.abs(Math.atan2(offset.y,Math.hypot(offset.x,offset.z))*180/Math.PI-angle)<.06)
    assert.ok(Math.abs(Math.atan2(offset.z,offset.x)*180/Math.PI-yaw)<.005)
    assert.ok(lowest>.003)
    const local=touch.worldToLocal(nearest.clone())
    at(-1e-6)
    const start=touch.localToWorld(local.clone())
    at(1e-6)
    const velocity=touch.localToWorld(local).sub(start).divideScalar(2e-6)
    assert.ok(Math.abs(speed-velocity.length())<.1)
    assert.ok(launchSpeed/velocity.length()<1.5)
    let left,right
    for(let step=-16;step<=16;step++){
      at(step/480)
      const a=actor.bones.lowerL.getWorldPosition(new Vector3())
      const b=actor.bones.lowerR.getWorldPosition(new Vector3())
      if(left){
        assert.ok(a.distanceTo(left)*480<13)
        assert.ok(b.distanceTo(right)*480<13)
      }
      left=a
      right=b
      if(Math.abs(step)<=3)assert.ok(clubClearance(actor,ball).lowest>.001)
    }
  }
})

test('shape, face and path turn the metal face around the teed ball',()=>{
  const actor=new Golfer(new Scene(),asset)
  const ball=new Vector3(0,RADIUS+.033,0)
  // Expected horizontal direction of the face relative to the stance.
  // Include both limits of the live controls and a spin-only change.
  for(const [hole,power,loft,shape,face,path,yaw] of [
    [11,1.073,-8,36,12,4,11.401],
    [15,.925,12,-36,-12,-18,-14.089],
    [14,1.073,-8,36,12,18,13.796],
    [3,1.073,-8,36,12,-18,8.038],
    [17,.98,-8,36,-12,-18,-7.996],
    [7,.9,6,36,12,18,25.037],
    [1,.875,1,-36,0,0,-1.482],
    [5,.7,-4,36,-12,18,-9.014]
  ]){
    const r=new Round(hole)
    r.loft=loft
    r.shape=shape
    r.fire(power,face,path)
    const {club,predicted:{launchSpeed,launchLoft,launchYaw}}=r
    const at=t=>{
      const p=swingPose(t,club,'Full',power,ball.y,false,launchSpeed,launchLoft,launchYaw)
      actor.update(ball,Math.PI/2,club,'Full',t,power,0,p)
      actor.root.updateMatrixWorld(true)
    }
    at(0)
    const {nearest,touch}=clubClearance(actor,ball)
    const normal=ball.clone().sub(nearest)
    assert.match(touch.material.customProgramCacheKey(),/-face$/)
    assert.ok(Math.abs(normal.length()-RADIUS)<.00001)
    assert.ok(Math.abs(Math.atan2(normal.z,normal.x)*180/Math.PI-yaw)<.01)
    const local=touch.worldToLocal(nearest)
    at(-1e-6)
    const start=touch.localToWorld(local.clone())
    at(1e-6)
    const speed=touch.localToWorld(local).distanceTo(start)/2e-6
    assert.ok(launchSpeed/speed<1.5)
    let previous
    for(let step=-16;step<=16;step++){
      at(step/480)
      const arms=['L','R'].map(side=>{
        const upper=actor.bones['upper'+side]
        const hand=actor.bones['hand'+side]
        assert.ok(upper.position.distanceTo(hand.position)<.715)
        return actor.bones['lower'+side].getWorldPosition(new Vector3())
      })
      if(previous)arms.forEach((elbow,i)=>assert.ok(elbow.distanceTo(previous[i])*480<13.5))
      previous=arms
      if(!(step%4))assert.ok(clubClearance(actor,ball).lowest>.001)
    }
  }
})

test('the bare fingers open around the shaft before the blade is caught',()=>{
  const actor=new Golfer(new Scene(),asset)
  const origin=new Vector3(0,RADIUS,0)
  const palm=actor.hands.R.palm,point=new Vector3()
  const line=new Line3()
  for(const i of [4,5,9,11]){
    const club=clubs[i]
    for(let tick=85*4;tick<=108*4;tick++){
      const time=tick/120
      const p=swingPose(time,club,'Full',.98,RADIUS)
      if(!p.uncurl)continue
      actor.update(origin,Math.PI/2,club,'Full',time,.98,0,p)
      actor.root.updateMatrixWorld(true)
      line.start.copy(actor.club.localToWorld(new Vector3(0,-.132,0)))
      line.end.copy(actor.club.localToWorld(new Vector3(0,.72,0)))
      const near=new Vector3()
      for(let k=0;k<palm.geometry.attributes.position.count;k++){
        palm.getVertexPosition(k,point).applyMatrix4(palm.matrixWorld)
        line.closestPointToPoint(point,true,near)
        assert.ok(near.distanceTo(point)>.0069,'shaft crossed fingers at '+tick/4)
      }
    }
  }
})

test('the sand wedge opens about the strike and clears the slope between ticks',()=>{
  const r=new Round(),replay=new Replay(r)
  const actor=new Golfer(new Scene(),asset)
  const point=new Vector3()
  for(const frame of [7319,23813,27768]){
    replay.seek(frame)
    const {origin,aim,club,type,power,course,predicted}=r
    const ground=course.height(origin.x,origin.z)
    const at=t=>{
      const p=swingPose(t,club,type,power,origin.y-ground,false,
        predicted.launchSpeed,predicted.launchLoft,predicted.launchYaw)
      actor.update(origin,aim,club,type,t,power,ground,p,course)
      actor.root.updateMatrixWorld(true)
    }
    at(0)
    const {nearest,touch}=clubClearance(actor,origin)
    assert.equal(touch.material.customProgramCacheKey(),'iron-face')
    const normal=origin.clone().sub(nearest)
    assert.ok(Math.abs(normal.length()-RADIUS)<1e-5)
    assert.ok(Math.abs(Math.asin(normal.normalize().y)-predicted.launchLoft)<.0001)
    const contact=touch.worldToLocal(nearest)
    at(-1e-6)
    const before=touch.localToWorld(contact.clone())
    at(1e-6)
    const velocity=touch.localToWorld(contact).sub(before).divideScalar(2e-6)
    const down=new Vector3(Math.sin(aim),0,-Math.cos(aim))
    assert.ok(velocity.dot(down)>32&&velocity.dot(down)<34)
    assert.ok(velocity.y<-.7&&velocity.y>-1.5)
    assert.ok(Math.abs(velocity.dot(new Vector3(-down.z,0,down.x)))<.18)
    // The low point falls between the 240 Hz solver samples.
    for(const offset of [-.125,-.08,-.04,-.02,0,.02,.04,.06,.08,.125]){
      at(offset/30)
      for(const part of actor.club.children.slice(-2)){
        const pos=part.geometry.attributes.position
        for(let i=0;i<pos.count;i++){
          point.fromBufferAttribute(pos,i).applyMatrix4(part.matrixWorld)
          assert.ok(point.y-course.height(point.x,point.z)>.0003,'heel at '+frame)
        }
      }
    }
  }
})

test('full and pitched lob wedges match all six deliveries and clear their actual lies',()=>{
  const r=new Round(),replay=new Replay(r),actor=new Golfer(new Scene(),asset)
  const point=new Vector3()
  for(const frame of [9455,14583,22120,30640,32951,35386]){
    replay.seek(frame)
    const {origin,aim,club,type,power,course,predicted}=r
    const ground=course.height(origin.x,origin.z)
    function apply(offset){
      const p=shotPose(r,offset/30,ground)
      actor.update(origin,aim,club,type,offset/30,power,ground,p,course)
      actor.root.updateMatrixWorld(true)
    }
    apply(0)
    const {nearest,touch}=clubClearance(actor,origin)
    assert.equal(touch.material.customProgramCacheKey(),'lob-face')
    const normal=origin.clone().sub(nearest)
    assert.ok(Math.abs(normal.length()-RADIUS)<1e-5)
    const az=aim+predicted.launchYaw,loft=predicted.launchLoft
    const expected=new Vector3(Math.sin(az)*Math.cos(loft),Math.sin(loft),-Math.cos(az)*Math.cos(loft))
    assert.ok(normal.angleTo(expected)<.0001,'delivery at '+frame)
    // Never infer clearance from the ball centre. On 14 the lower
    // edge passes closest to the bank after the face has moved on.
    for(const offset of [-30,-.08,0,.02,.04,.06,.08,.125]){
      apply(offset)
      for(const part of actor.club.children.slice(-2)){
        const pos=part.geometry.attributes.position
        for(let i=0;i<pos.count;i++){
          point.fromBufferAttribute(pos,i).applyMatrix4(part.matrixWorld)
          assert.ok(point.y-course.height(point.x,point.z)>.0003,'sole at '+frame+' + '+offset)
        }
      }
    }
  }
})

test('the shoes mark the turf they press on, and a raised heel leaves only the toe',()=>{
  const actor=new Golfer(new Scene(),asset),club=clubs[11]
  const course={height:()=>0},origin=new Vector3(0,RADIUS,0)
  const marks=[new Vector4(),new Vector4()]
  const apply=heel=>{
    actor.update(origin,0,club,'Full',-1,1,0,{...swingPose(-1,club,'Full',1,RADIUS),heel},course)
    actor.root.updateMatrixWorld(true)
    actor.soles(course,marks)
    return marks.map(m=>m.clone())
  }
  const flat=apply(0),raised=apply(1)
  for(const m of flat)assert.ok(Math.abs(Math.hypot(m.z,m.w)-.105*actor.root.scale.x)<.006)
  // Both shoes stand a stance apart.
  assert.ok(Math.hypot(flat[0].x-flat[1].x,flat[0].y-flat[1].y)>.2)
  assert.ok(Math.hypot(raised[1].z,raised[1].w)<.5*Math.hypot(flat[1].z,flat[1].w))
  assert.deepEqual(raised[0].toArray().map(v=>+v.toFixed(5)),flat[0].toArray().map(v=>+v.toFixed(5)))
  // Nobody presses the grass when the player is out of the picture.
  actor.root.visible=false
  actor.soles(course,marks)
  for(const m of marks)assert.ok(m.x>9e4)
})
