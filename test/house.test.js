import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {cottage,hamlet} from '../src/render/house.js'
import {Course} from '../src/game/course.js'
import {structureCaster} from '../src/render/shade.js'

const plan={width:13,depth:8.2,eave:3}
test('every style of home is whole, repeats exactly and keeps to its plot',()=>{
  for(const style of ['mission','ranch','slate'])for(let seed=1;seed<7;seed++){
    const a=cottage(new T.Group(),[0,0,0],0,{...plan,style,seed}),b=cottage(new T.Group(),[0,0,0],0,{...plan,style,seed})
    const {position,normal}=a.geometry.attributes
    assert.deepEqual(position.array,b.geometry.attributes.position.array)
    assert.ok(position.count/3<26000,`${position.count/3} triangles`)
    for(let i=0;i<normal.count;i++)assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-3)
    a.geometry.computeBoundingBox()
    const {min,max}=a.geometry.boundingBox
    assert.ok(max.x<plan.width/2+1.2&&min.x>-plan.width/2-1.2)
    assert.ok(max.z<plan.depth/2+4&&min.z>-plan.depth/2-1.2)
    assert.ok(max.y>5&&max.y<7.5)
  }
})

test('the sides of a roof are laid with courses measured along its slope',()=>{
  const {geometry}=cottage(new T.Group(),[0,0,0],0,{...plan,style:'slate',seed:2})
  const {position,normal,uv}=geometry.attributes,p=new T.Vector3(),q=new T.Vector3()
  let laid=0
  for(let i=0;i<position.count;i+=3){
    if(normal.getY(i)<.85||normal.getY(i)>.985||position.getY(i)<2.9)continue
    // Points that are level with each other share the same course.
    for(let k=0;k<3;k++){
      const a=i+k,b=i+(k+1)%3
      p.fromBufferAttribute(position,a);q.fromBufferAttribute(position,b)
      if(Math.abs(p.y-q.y)<1e-5&&p.distanceTo(q)>.5){
        assert.ok(Math.abs(uv.getY(a)-uv.getY(b))<1e-4)
        assert.ok(Math.abs(uv.getX(a)-uv.getX(b))>1e-3)
        laid++
      }
    }
  }
  assert.ok(laid>=4)
})

test('a hamlet keeps every home in place in a single draw',()=>{
  const scene=new T.Scene(),c=new Course(3),homes=hamlet(scene,c)
  homes.cottage(-40,300,0,{...plan,tint:[.5,.5,.5]})
  homes.cottage(60,320,1.2,plan)
  const all=homes.finish()
  assert.equal(scene.children.length,1)
  all.geometry.computeBoundingBox()
  const {min,max}=all.geometry.boundingBox
  assert.ok(min.x<-45&&max.x>63&&min.z<-320&&max.z>-300)
})

test('everything built casts into the shadow map of the whole hole, where it stands',()=>{
  const scene=new T.Scene(),group=new T.Group()
  group.position.set(30,2,-200)
  scene.add(group)
  cottage(group,[5,0,0],0,plan)
  scene.add(new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial()))
  const structures=structureCaster(scene)
  assert.equal(structures.count,1,'plain meshes stay out')
  let drawn
  structures.cast({render:stage=>{drawn=stage}},null,new T.Vector3(0,1,0))
  const [caster]=drawn.children
  assert.deepEqual(new T.Vector3().setFromMatrixPosition(caster.matrixWorld).toArray(),[35,2,-200])
  assert.equal(caster.material.uniforms.toSun.value.y,1)
  structures.dispose()
})
