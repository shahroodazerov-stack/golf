import test from 'node:test'
import assert from 'node:assert/strict'
import { PlaneGeometry,Vector3 } from 'three'
import { waveCloth } from '../src/render/flag.js'

test('flag is pinned, preserves length during gusts and restores its folds on seek',()=>{
  const mesh=new PlaneGeometry(.493,.327,24,12),p=mesh.attributes.position
  waveCloth(mesh,15,1.1)
  const copy=p.array.slice()
  waveCloth(mesh,16.1,1.1)
  assert.notDeepEqual(p.array,copy)
  for(let j=0;j<13;j++){
    const at=i=>new Vector3().fromBufferAttribute(p,25*j+i)
    assert.ok(at(0).distanceTo(new Vector3(0,-j*.327/12,0))<1e-7)
    for(let i=0;i<24;i++)assert.ok(Math.abs(at(i+1).distanceTo(at(i))-.493/24)<1e-7)
  }
  waveCloth(mesh,15,1.1)
  assert.deepEqual(p.array,copy)
})
