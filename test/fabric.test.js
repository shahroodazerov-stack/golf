import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BufferGeometry,BufferAttribute} from 'three'
import {tailor} from '../src/render/tailor.js'

test('refined garments share edge vertices and retain normalized rig weights',()=>{
  const dir=new URL('../public/assets/',import.meta.url)
  const rig=JSON.parse(readFileSync(new URL('player.json',dir)))
  const bin=readFileSync(new URL('player.bin',dir))
  let offset=bin.byteOffset
  function read(Type,n,k){
    const a=new Type(bin.buffer,offset,n*k)
    offset+=a.byteLength
    return new BufferAttribute(a,k)
  }
  for(const [name,n,indices] of rig.groups){
    const geo=new BufferGeometry()
    geo.setAttribute('position',read(Float32Array,n,3))
    geo.setAttribute('uv',read(Float32Array,n,2))
    geo.setAttribute('skinIndex',read(Uint8Array,n,4))
    geo.setAttribute('skinWeight',read(Float32Array,n,4))
    geo.setIndex(read(Uint32Array,indices,1))
    const edges=new Set(),idx=geo.index.array
    for(let i=0;i<indices;i++){
      const a=idx[i],b=idx[i%3===2?i-2:i+1]
      edges.add(Math.min(a,b)*n+Math.max(a,b))
    }
    tailor(geo,name)
    const {position,uv,skinIndex,skinWeight}=geo.attributes
    const count=name==='skin'?n:n+edges.size
    assert.equal(geo.index.count,indices*(name==='skin'?1:4))
    for(const attr of [position,uv,skinIndex,skinWeight]){
      assert.equal(attr.count,count)
      assert.ok(attr.array.every(Number.isFinite))
    }
    assert.ok(geo.index.array.every(v=>v<count))
    assert.ok(skinIndex.array.every(i=>i<rig.names.length))
    for(let i=0;i<count;i++){
      const sum=skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i)
      assert.ok(Math.abs(sum-1)<1e-5)
    }
  }
})
