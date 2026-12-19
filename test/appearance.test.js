import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Quaternion,Raycaster,Scene,ShaderLib,Texture,Triangle,Vector3} from 'three'
import {buildPlayer,Golfer} from '../src/render/golfer.js'
import {clubs,RADIUS} from '../src/game/physics.js'
import {swingPose} from '../src/render/swing.js'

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
  assert.equal(keys.size,3)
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
  const top=point(0,-36.4,112.9),bottom=point(0,-37.8,113.2),corner=point(22.5,-34.6,109)
  const neutral=corner()
  assert.ok(upperLid().y-lowerLid().y>.006)
  assert.ok(top().y-bottom().y<.002)
  apply({blink:1,jawOpen:1})
  assert.ok(Math.abs(upperLid().y-lowerLid().y)<.0005)
  assert.ok(Math.abs(top().y-bottom().y-.023)<.002)
  assert.ok(teeth.visible)
  apply({blink:-1,jawOpen:0,smile:2})
  assert.deepEqual(skin.morphTargetInfluences,[0,0,1])
  assert.ok(corner().y>neutral.y+.006)
  assert.ok(corner().x>neutral.x)
  assert.deepEqual(actor.bones.head.position,p)
  assert.ok(actor.bones.head.quaternion.equals(q))
  apply({})
  assert.deepEqual(skin.morphTargetInfluences,[0,0,0])
  assert.deepEqual(corner(),neutral)
  assert.ok(!teeth.visible)
})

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
    let lowest=Infinity,nearest=new Vector3(1,1,1)
    for(const part of actor.club.children){
      const {index,attributes:{position}}=part.geometry
      const point=i=>new Vector3().fromBufferAttribute(position,index?index.getX(i):i)
        .applyMatrix4(part.matrixWorld)
      const count=index?.count??position.count
      for(let i=0;i<count;i+=3){
        const triangle=new Triangle(point(i),point(i+1),point(i+2))
        lowest=Math.min(lowest,triangle.a.y,triangle.b.y,triangle.c.y)
        const p=triangle.closestPointToPoint(ball,new Vector3())
        if(p.distanceToSquared(ball)<nearest.distanceToSquared(ball))nearest=p
      }
    }
    assert.ok(lowest>=0&&lowest<(p===chip?.001:.006))
    assert.ok(Math.abs(nearest.distanceTo(ball)-RADIUS)<.0001)
    assert.ok(nearest.y<RADIUS&&nearest.x<0)
  }
})

test('expressions follow the missed pitch and ace on fractional frames and rewind',async()=>{
  const {pitchReaction,aceSalute}=await import('../src/render/turn.js')
  const r={origin:new Vector3(),course:{height:()=>0},club:clubs[11],type:'Chip',power:.94}
  assert.equal(pitchReaction(r,9).blink,0)
  assert.equal(pitchReaction(r,12).blink,1)
  assert.equal(pitchReaction(r,36).blink,0)
  assert.ok(pitchReaction(r,96).jawOpen>.2)
  assert.equal(pitchReaction(r,168).jawOpen,0)
  const first=aceSalute(r,37704)
  assert.equal(first.jawOpen,1)
  assert.equal(aceSalute(r,37714).blink,1)
  assert.equal(aceSalute(r,37716).blink,.5)
  assert.equal(aceSalute(r,37742).jawOpen,0)
  assert.ok(aceSalute(r,37790).smile>.5)
  assert.equal(aceSalute(r,37704).jawOpen,first.jawOpen)
  for(let f=37694;f<37922;f+=.25){
    const p=aceSalute(r,f)
    for(const w of [p.blink,p.jawOpen,p.smile])assert.ok(w>=0&&w<=1)
  }
})
