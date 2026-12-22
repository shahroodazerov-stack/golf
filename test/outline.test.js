import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three'
import {buildPlayer} from '../src/render/golfer.js'
import {insideTriangles,underCanopy} from '../src/render/shade.js'

const asset=name=>new URL('../public/assets/'+name,import.meta.url)

test('The arm stays inside the sleeve above the hem',()=>{
  const rig=JSON.parse(fs.readFileSync(asset('player.json')))
  const bytes=fs.readFileSync(asset('player.bin'))
  const {geometry}=buildPlayer(rig,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),null)
  for(const side of ['L','R']){
    const pivot=name=>new T.Vector3(...rig.pivots[rig.names.indexOf(name+side)])
    const from=pivot('upper'),axis=pivot('lower').sub(from).normalize()
    const across=new T.Vector3(0,0,1).projectOnPlane(axis).normalize(),up=axis.clone().cross(across)
    const around=mesh=>{
      const p=new T.Vector3(),list=[],{position}=mesh.attributes
      for(let i=0;i<position.count;i++){
        const depth=p.fromBufferAttribute(position,i).sub(from).dot(axis)
        const r=p.addScaledVector(axis,-depth).length()
        if(depth>.1&&r<.08)list.push({depth,r,angle:Math.atan2(p.dot(up),p.dot(across))})
      }
      return list
    }
    const cloth=around(geometry.polo),hem=Math.max(...cloth.map(v=>v.depth))
    let checked=0
    for(const v of around(geometry.skin)){
      if(v.depth>hem-.005)continue
      const near=cloth.filter(c=>Math.abs(c.depth-v.depth)<.016&&Math.cos(c.angle-v.angle)>.92)
      if(!near.length)continue
      const room=Math.min(...near.map(c=>c.r))-v.r
      assert.ok(room>.0025,`${side}: ${(room*1000).toFixed(1)} mm at ${((hem-v.depth)*100).toFixed(1)} cm above the hem`)
      checked++
    }
    assert.ok(checked>40,`${checked} vertices`)
  }
})

test('Lit materials interpolate inside their triangles',()=>{
  const shader={vertexShader:'varying vec3 a;',fragmentShader:'varying vec3 a;'}
  insideTriangles(shader)
  assert.match(shader.vertexShader,/^#undef varying\n#define varying centroid out\n/)
  assert.match(shader.fragmentShader,/^#undef varying\n#define varying centroid in\n/)
  // Every lit material of a scene gets it, after its own changes.
  const scene=new T.Scene(),material=new T.MeshStandardMaterial()
  material.onBeforeCompile=own=>{own.fragmentShader='varying float mine;\n'+own.fragmentShader}
  scene.add(new T.Mesh(new T.BufferGeometry(),material))
  underCanopy(scene)
  const compiled={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader}
  material.onBeforeCompile(compiled)
  assert.ok(compiled.fragmentShader.startsWith('#undef varying'))
  assert.ok(compiled.fragmentShader.indexOf('centroid in')<compiled.fragmentShader.indexOf('varying float mine'))
  // The far side of a limb keeps its outward normal along the outline.
  assert.match(T.ShaderChunk.normal_fragment_begin,/!gl_FrontFacing&&dot/)
})
