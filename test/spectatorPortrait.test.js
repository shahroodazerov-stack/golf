import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {random} from '../src/game/course.js'
import {people} from '../src/render/gallery.js'
import {readPortrait} from '../src/render/spectatorPortrait.js'
import {spectatorGeometry} from '../src/render/spectatorGeometry.js'
import {portraitLimit} from '../src/render/spectatorLOD.js'
import {texelsPerPose} from '../src/render/spectatorMotion.js'

const asset=name=>readFileSync(new URL('../public/assets/'+name,import.meta.url))
const face=readPortrait(Uint8Array.from(asset('spectatorHead.bin')).buffer)
const model={...JSON.parse(asset('fan.json')),portrait:{...face,map:new T.Texture(),footwear:true}}

test('portrait geometry retains UV seams around the eyes and ears within the close-up budget',()=>{
  const {vertices:v,indices}=face
  assert.ok(v.every(Number.isFinite))
  for(let i=0;i<indices.length;i++){
    const a=5*indices[i],b=5*indices[i%3===2?i-2:i+1]
    assert.ok(a<v.length && b<v.length)
    assert.ok(Math.hypot(v[a+3]-v[b+3],v[a+4]-v[b+4])<.08)
  }
  const geometry=spectatorGeometry(model.portrait)
  assert.ok(geometry.index.count/3<5100)
  assert.ok(geometry.attributes.normal.array.every(Number.isFinite))
  assert.ok(geometry.attributes.position.array.every(Number.isFinite))
})

function gallery(points,shadow=false){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,16/9,.05,800)
  const time={value:4.1},cheer={value:.75,target:{value:new T.Vector3(0,0,0)}}
  people(scene,points.map(([x,z])=>({x,y:0,z,yaw:0,style:{height:1}})),model,random(549),time,cheer,shadow)
  scene.updateMatrixWorld()
  const [group]=scene.children
  const [base,high]=group.children
  function pan(x,z){
    camera.position.set(x,1,z)
    camera.updateMatrixWorld()
    group.update(camera)
  }
  return {pan,base,high,time}
}

function sample(mesh){
  const shader={...T.ShaderLib.lambert,uniforms:{}}
  mesh.material.onBeforeCompile(shader)
  mesh.onBeforeRender()
  const {trousers,complexion,hat,wardrobe,motion}=mesh.geometry.attributes
  return [mesh.instanceMatrix,mesh.instanceColor,trousers,complexion,hat,wardrobe,motion]
    .map(a=>a.array.slice(0,a.itemSize))
    .concat([shader.uniforms.fanPose.value.image.data.slice(0,4*texelsPerPose)])
}

test('changing resolution and rewinding preserve the figure, outfit, and exact pose',()=>{
  const {base,high,pan,time}=gallery([[0,0],[55,0]])
  pan(0,5)
  assert.equal(base.count,0)
  assert.equal(high.count,1)
  const close=sample(high)
  pan(0,25)
  assert.equal(base.count,1)
  assert.equal(high.count,0)
  assert.deepEqual(sample(base),close)
  pan(55,5)
  assert.notDeepEqual(sample(high),close)
  pan(0,5)
  time.value+=.3
  assert.notDeepEqual(sample(high).at(-1),close.at(-1))
  time.value=4.1
  assert.deepEqual(sample(high),close)
})

test('the nearest spectators get portraits, and off-camera casters stay in the shadow pass',()=>{
  const points=Array.from({length:portraitLimit+8},(_,i)=>[(i%8-3.5)*.7,Math.floor(i/8)])
  points.push([120,0])
  for(const shadow of [true,false]){
    const {base,high,pan}=gallery(points,shadow)
    pan(0,9)
    assert.equal(high.count,portraitLimit)
    assert.equal(base.count,shadow?9:8)
    for(let i=0;i<high.count;i++)assert.ok(high.instanceMatrix.array[i*16+14]>=1)
    for(let i=0;i<base.count;i++)assert.equal(base.instanceMatrix.array[i*16+14],0)
    if(shadow){
      const depth={...T.ShaderLib.depth,uniforms:{}}
      high.customDepthMaterial.onBeforeCompile(depth)
      high.onBeforeShadow()
      const pose=depth.uniforms.fanPose.value
      const before=pose.version
      sample(high)
      assert.equal(pose.version,before)
    }
    pan(60,2)
    assert.equal(high.visible,false)
    assert.equal(base.count,shadow?points.length:0)
  }
})

test('people far away trade triangles for speed and keep their outfit',()=>{
  const near={...JSON.parse(asset('near.json')),portrait:model.portrait,distant:model}
  const count=data=>spectatorGeometry(...data).index.count/3
  assert.ok(count([model,true])<.62*count([model]))
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,16/9,.05,800)
  people(scene,[{x:0,y:0,z:0,yaw:0,style:{height:1}}],near,random(549),{value:4.1},{value:0})
  scene.updateMatrixWorld()
  const [group]=scene.children,seen=[]
  for(const z of [5,16,60,150]){
    camera.position.set(0,1,z)
    camera.updateMatrixWorld()
    group.update(camera)
    const shown=group.children.filter(mesh=>mesh.count)
    assert.equal(shown.length,1,`one figure at ${z} m`)
    seen.push([shown[0].geometry.index.count,...shown[0].geometry.attributes.trousers.array.slice(0,4)])
  }
  for(let i=1;i<4;i++){
    assert.ok(seen[i][0]<seen[i-1][0],'each step back is plainer')
    assert.deepEqual(seen[i].slice(1),seen[0].slice(1))
  }
})

test('a large crowd shares its movement between two frames and stays whole after a cut',()=>{
  const {base,pan,time}=gallery(Array.from({length:90},(_,i)=>[i%15-7,-Math.floor(i/15)]))
  pan(0,26)
  assert.equal(base.count,90)
  const shader={...T.ShaderLib.lambert,uniforms:{}}
  base.material.onBeforeCompile(shader)
  const {data}=shader.uniforms.fanPose.value.image,size=4*texelsPerPose
  const pose=()=>{base.onBeforeRender();return Array.from({length:90},(_,i)=>data.slice(i*size,(i+1)*size).join())}
  const moved=(a,b)=>a.filter((p,i)=>p!==b[i]).length
  let last=pose()
  const next=dt=>{time.value+=dt;const now=pose(),n=moved(now,last);last=now;return n}
  assert.equal(next(1/60),45)
  assert.equal(next(1/60),45)
  assert.equal(next(.5),90)
  // Both halves together are what a single pass would give, a frame apart.
  assert.equal(next(-.2),90)
})
