import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {people} from '../src/render/gallery.js'
import {armZ,shoulderX,shoulderY,elbowY,wristY,texelsPerPose} from '../src/render/spectatorMotion.js'
import {random} from '../src/game/course.js'
import {smooth} from '../src/game/physics.js'

const model=name=>JSON.parse(readFileSync(new URL('../public/assets/'+name+'.json',import.meta.url)))
const near=model('near'),far=model('fan')
function program(material,type){
  const shader={...T.ShaderLib[type],uniforms:{}}
  material.onBeforeCompile(shader)
  return shader
}
function spectators(count,{data=far,shadow=false,rng=random(37),spacing=0}={}){
  const scene=new T.Scene()
  const items=Array.from({length:count},(_,i)=>({x:i*spacing,y:0,z:0,yaw:0}))
  const time={value:0},cheer={value:0,target:{value:new T.Vector3(0,.1,10)}}
  people(scene,items,data,rng,time,cheer,shadow)
  const [mesh]=scene.children
  const texture=program(mesh.material,'lambert').uniforms.fanPose.value
  const matrices=texture.image.data
  function joint(person,bone){
    const start=(person*texelsPerPose+bone*3)*4
    return new T.Matrix4().set(...matrices.subarray(start,start+12),0,0,0,1)
  }
  return {mesh,time,cheer,texture,matrices,joint}
}

test('both crowd tiers use one indexed draw and preserve the course random stream',()=>{
  for(const data of [near,far]){
    const rng=random(19283),reference=random(19283)
    const {mesh}=spectators(256,{data,rng})
    for(let i=0;i<256*13;i++)reference()
    assert.equal(reference(),rng())
    assert.equal(mesh.parent.children.length,1)
    assert.ok(mesh.isInstancedMesh)
    assert.ok(mesh.geometry.index.count/3<=(data===near?2110:700))
    const {trousers,wardrobe,motion}=mesh.geometry.attributes
    const folded=Array.from({length:mesh.count},(_,i)=>i).filter(i=>motion.getY(i)<.26)
    assert.ok(folded.some(i=>wardrobe.getX(i)>.6))
    assert.ok(folded.some(i=>wardrobe.getX(i)<.6))
    assert.deepEqual(new Set(Array.from({length:mesh.count},(_,i)=>trousers.getW(i))),new Set([0,1,2,3]))
    for(let i=0;i<mesh.count;i++){
      const m=new T.Matrix4()
      mesh.getMatrixAt(i,m)
      assert.ok(m.elements[1]===0)
      assert.ok(m.elements[9]===0)
    }
  }
})

test('shoulders, elbows and wrists meet at fixed bone lengths through a cheer',()=>{
  const {mesh,time,cheer,joint}=spectators(36)
  const p=(i,b,s,y)=>new T.Vector3(shoulderX*s,y,armZ).applyMatrix4(joint(i,b))
  for(const level of [0,.2,.35,.48,.6,.75,1,.4,0]){
    cheer.value=level
    time.value+=.08
    mesh.onBeforeRender()
    for(let i=0;i<mesh.count;i++)for(const side of [1,-1]){
      const upper=side===1?2:5
      const shoulder=p(i,upper,side,shoulderY),elbow=p(i,upper+1,side,elbowY),wrist=p(i,upper+2,side,wristY)
      assert.ok(shoulder.distanceTo(p(i,0,side,shoulderY))<1e-6)
      assert.ok(elbow.distanceTo(p(i,upper,side,elbowY))<1e-6)
      assert.ok(wrist.distanceTo(p(i,upper+1,side,wristY))<1e-6)
      assert.ok(Math.abs(shoulder.distanceTo(elbow)-(shoulderY-elbowY))<1e-6)
      assert.ok(Math.abs(elbow.distanceTo(wrist)-(elbowY-wristY))<1e-6)
    }
  }
})

test('the 600 ms reaction ramp carries hands over the shoulders without a jump',()=>{
  const {mesh,time,cheer,joint}=spectators(4)
  const {motion}=mesh.geometry.attributes
  motion.setXYZW(0,.14,.29,.73,.26)
  motion.setXYZW(1,-.97,.65,.71,.68)
  motion.setXYZW(2,-.19,.86,.94,.81)
  motion.setXYZW(3,.23,.78,.87,.87)
  const previous=[]
  for(let f=0;f<=60;f++){
    time.value=f/30
    cheer.value=smooth(0,.6,time.value)*smooth(2,1.4,time.value)
    mesh.onBeforeRender()
    for(let i=0;i<mesh.count;i++)for(const b of [3,4,6,7]){
      const y=b===3||b===6?elbowY:wristY
      const p=new T.Vector3(b<5?shoulderX:-shoulderX,y,armZ).applyMatrix4(joint(i,b))
      const k=i*8+b
      if(f>0)assert.ok(p.distanceTo(previous[k])<.17,'arm moved too quickly in one frame')
      previous[k]=p
    }
  }
})

test('palms clap repeatedly, a wave reaches overhead and a phone stays level',()=>{
  const {mesh,time,cheer,joint}=spectators(3)
  const {motion}=mesh.geometry.attributes
  motion.setXYZW(0,.43,.5,.43,.48)
  motion.setXYZW(1,.37,.78,.98,.66)
  motion.setXYZW(2,.81,.98,.93,.54)
  cheer.value=1
  const hand=(i,s)=>new T.Vector3(s*shoulderX,wristY-.088,armZ).applyMatrix4(joint(i,s===1?4:7))
  let close=false,beats=0,spread=0
  for(let frame=0;frame<120;frame++){
    time.value=frame/120
    mesh.onBeforeRender()
    const gap=hand(0,1).distanceTo(hand(0,-1))
    if(gap<.062 && !close)beats++
    close=gap<.062
    spread=Math.max(spread,gap)
    assert.ok(gap>.03)
    assert.ok(hand(1,1).y>1.85)
    assert.ok(Math.abs(hand(2,1).y-1.55)<.084)
  }
  assert.ok(beats>=2 && beats<=4)
  assert.ok(spread>.25)
  // A routine drive gives a quieter reaction than a holed shot.
  motion.setXYZW(0,.23,.78,.42,.82)
  cheer.value=.65
  let contact=1
  for(let frame=0;frame<30;frame++){
    time.value=frame/30
    mesh.onBeforeRender()
    contact=Math.min(contact,hand(0,1).distanceTo(hand(0,-1)))
  }
  assert.ok(contact<.062)
})

test('heads follow a world-space ball, including a tee at the world origin',()=>{
  const {mesh,cheer,joint}=spectators(1,{rng:()=>.5})
  mesh.position.set(11,0,-3)
  mesh.rotation.y=Math.PI/2
  mesh.updateMatrixWorld()
  const look=()=>{
    mesh.onBeforeRender()
    return new T.Vector3(0,0,1).transformDirection(joint(0,1))
  }
  cheer.target.value.set(19,1.68,-11)
  assert.ok(look().x>.39)
  cheer.target.value.z=5
  assert.ok(look().x<-.39)
  cheer.target.value.set(0,0,0)
  assert.ok(Number.isFinite(look().length()))
  delete cheer.target
  assert.ok(Math.abs(look().x)<.01)
})

test('a spectator shades one eye while another releases a rear clasp around the hips',()=>{
  const {mesh,time,cheer,joint}=spectators(2)
  const {motion}=mesh.geometry.attributes
  motion.setXYZW(0,.35,.77,.45,.43)
  motion.setXYZW(1,.74,.83,.34,.62)
  const wrist=(i,s)=>new T.Vector3(s*shoulderX,wristY,armZ).applyMatrix4(joint(i,s===1?4:7))
  mesh.onBeforeRender()
  assert.ok(wrist(1,1).y>1.65)
  assert.ok(wrist(1,-1).y<1.1)
  for(const side of [-1,1])assert.ok(wrist(0,side).z<-.12)
  for(let f=1;f<=20;f++){
    time.value=f/30
    cheer.value=.65*smooth(0,.6,time.value)
    mesh.onBeforeRender()
    for(const side of [-1,1]){
      const hand=wrist(0,side)
      if(Math.abs(hand.z)<.07)assert.ok(Math.abs(hand.x)>.16)
    }
  }
  for(const side of [-1,1])assert.ok(wrist(0,side).z>.31)
})

test('culled rows, rewind and animated shadows all use the correct pose',()=>{
  const {mesh,time,matrices}=spectators(25,{spacing:3})
  function pan(x){
    const camera=new T.OrthographicCamera(-3.8,3.8,3,-3,.1,13)
    camera.position.set(x,0,5)
    camera.updateMatrixWorld()
    const frustum=new T.Frustum().setFromProjectionMatrix(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse))
    assert.ok(mesh.intersectsFrustum(frustum))
    mesh.onBeforeRender()
    return matrices.slice(0,mesh.count*texelsPerPose*4)
  }
  const start=pan(3)
  assert.notDeepEqual(pan(54),start)
  time.value=21
  assert.notDeepEqual(pan(3),start)
  time.value=0
  assert.deepEqual(pan(3),start)
  const shaded=spectators(10,{data:near,shadow:true})
  shaded.mesh.onBeforeShadow()
  const shadow=program(shaded.mesh.customDepthMaterial,'depth')
  assert.equal(shadow.uniforms.fanPose.value,shaded.texture)
  assert.match(shadow.vertexShader,/poseFan\(transformed,/)
  const first=shaded.texture.version
  shaded.mesh.onBeforeRender()
  assert.equal(shaded.texture.version,first)
  let disposed=0
  shaded.texture.addEventListener('dispose',()=>disposed++)
  shaded.mesh.customDepthMaterial.addEventListener('dispose',()=>disposed++)
  shaded.mesh.dispose()
  assert.equal(disposed,2)
})
