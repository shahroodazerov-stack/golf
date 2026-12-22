import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {cullGrid,cullInstances,inSections} from '../src/render/visibility.js'

function cameraAt(x,z,width=4){
  const c=new T.OrthographicCamera(-width,width,width,-width,.1,18)
  c.position.set(x,0,z)
  c.updateMatrixWorld()
  return new T.Frustum().setFromProjectionMatrix(c.projectionMatrix.clone().multiply(c.matrixWorldInverse))
}

test('a pan and rewind preserve the per-spectator animation, transform and clothing',()=>{
  const g=new T.BoxGeometry(1,2,.6)
  const m=new T.InstancedMesh(g,new T.MeshLambertMaterial(),10)
  const values=[]
  for(let i=0;i<10;i++){
    m.setMatrixAt(i,new T.Matrix4().makeTranslation(i*3,0,0))
    m.setColorAt(i,new T.Color(i/16,.5,1))
    values.push(4*i,1,2,3)
  }
  g.setAttribute('motion',new T.InstancedBufferAttribute(new Float32Array(values),4))
  m.position.set(0,0,-3)
  m.updateMatrixWorld()
  cullInstances(m,.2)
  for(const [x,start,end] of [[0,0,2],[9,2,5],[-33,0,0],[25,7,10],[0,0,2]]){
    assert.equal(m.intersectsFrustum(cameraAt(x,0)),end>start)
    assert.equal(m.count,end-start)
    for(let i=0;i<m.count;i++){
      assert.equal(g.attributes.motion.getX(i),4*(start+i))
      assert.equal(m.instanceColor.getX(i),(start+i)/16)
      const matrix=new T.Matrix4()
      m.getMatrixAt(i,matrix)
      assert.equal(matrix.elements[12],(start+i)*3)
    }
  }
})

test('tile boundaries share normals and a broad view restores every triangle',()=>{
  const geom=new T.PlaneGeometry(100,10,100,10)
  const m=new T.Mesh(geom,new T.MeshLambertMaterial())
  const original=geom.index.array.slice()
  const normals=geom.attributes.normal.array.slice()
  cullGrid(m,101,11,8)
  assert.equal(m.intersectsFrustum(cameraAt(12,5)),true)
  assert.ok(geom.drawRange.count<original.length/3)
  assert.equal(m.intersectsFrustum(cameraAt(140,5)),false)
  assert.equal(m.intersectsFrustum(cameraAt(0,5,100)),true)
  const faces=indices=>{
    const result=[]
    for(let i=0;i<indices.length;i+=3)result.push(indices.slice(i,i+3).join(','))
    return result.sort()
  }
  assert.equal(geom.drawRange.count,original.length)
  assert.deepEqual(faces(geom.index.array),faces(original))
  assert.deepEqual(geom.attributes.normal.array,normals)
})

test('the two spectator models share vertices without merging seams between clothing and skin',async()=>{
  const {people}=await import('../src/render/gallery.js')
  const {readFile}=await import('node:fs/promises')
  for(const name of ['near','fan']){
    const file=new URL('../public/assets/'+name+'.json',import.meta.url)
    const data=JSON.parse(await readFile(file,'utf8'))
    const root=new T.Scene()
    people(root,[{x:0,y:0,z:0,yaw:0}],data,()=>.5,{value:1},{value:0})
    const {index,attributes}=root.children[0].geometry
    assert.ok(attributes.position.count<index.count/4)
    for(let i=0;i<index.count;i+=3){
      const region=attributes.region.getX(index.getX(i))
      assert.equal(region,attributes.region.getX(index.getX(i+1)))
      assert.equal(region,attributes.region.getX(index.getX(i+2)))
    }
  }
})

test('strips of rock keep every stone, its colour and its shadow',()=>{
  const rocks=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),200)
  rocks.castShadow=rocks.receiveShadow=true
  rocks.userData.reef=true
  const m=new T.Matrix4(),c=new T.Color(),all=[]
  for(let i=0;i<200;i++){
    m.makeTranslation(i%7,0,-1.5*i)
    rocks.setMatrixAt(i,m)
    rocks.setColorAt(i,c.setRGB(i/200,.5,.25))
    all.push([i%7,-1.5*i,i/200].map(v=>v.toFixed(3)).join())
  }
  const group=inSections(rocks,36),found=[]
  assert.ok(group.children.length>=8)
  for(const strip of group.children){
    assert.ok(strip.castShadow&&strip.receiveShadow&&strip.userData.reef)
    for(let i=0;i<strip.count;i++){
      strip.getMatrixAt(i,m)
      strip.getColorAt(i,c)
      const at=new T.Vector3().setFromMatrixPosition(m)
      found.push([at.x,at.z,c.r].map(v=>v.toFixed(3)).join())
      assert.ok(strip.boundingSphere.containsPoint(at))
    }
  }
  assert.deepEqual(found.sort(),all.sort())
})
