import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Raycaster,Scene,ShaderLib,Texture,Vector3} from 'three'
import {buildPlayer,Golfer} from '../src/render/golfer.js'
import {clubs} from '../src/game/physics.js'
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
