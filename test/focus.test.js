import test from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,PerspectiveCamera,Scene} from 'three'
import {focusRadius,PortraitLens} from '../src/render/focus.js'

test('a longer lens and closer subject increase background defocus',()=>{
  const radius=focusRadius(7,6.5,10)
  assert.ok(radius*360>3&&radius*360<5)
  assert.ok(focusRadius(12,6.5,10)<radius)
  assert.ok(focusRadius(7,4,10)>radius)
  assert.ok(Math.abs(focusRadius(7,6.5,20)*2-radius)<1e-8)
  assert.equal(focusRadius(3,.06,1),.018)
})

test('portrait focus follows the head, restores the target and releases colour and depth',()=>{
  const lens=new PortraitLens(),scene=new Scene(),camera=new PerspectiveCamera(7,16/9,.04,3000)
  const head=new Object3D()
  head.position.set(.25,.2,-6.5)
  scene.add(head)
  const original={},calls=[]
  let width=640
  const renderer={
    capabilities:{maxSamples:4},
    target:original,getRenderTarget(){return this.target},setRenderTarget(t){this.target=t},
    getDrawingBufferSize:v=>v.set(width,360),render(s){calls.push([this.target,s])}
  }
  lens.render(renderer,scene,camera,head,10)
  const target=lens.target
  assert.equal(calls[0][0],target)
  assert.equal(calls[0][1],scene)
  assert.equal(calls[1][0],original)
  const terms=lens.uniforms.depthTerms.value
  const depth=(head.position.clone().project(camera).z+1)/2
  assert.ok(Math.abs(terms.x+depth*terms.y)<1e-6)
  let released=0
  target.addEventListener('dispose',()=>released++)
  width=1280
  lens.render(renderer,scene,camera,head,10)
  assert.equal(released,1)
  assert.equal(renderer.target,original)
  lens.release()
  assert.equal(lens.uniforms.picture.value,null)
  assert.equal(lens.uniforms.distances.value,null)
})
