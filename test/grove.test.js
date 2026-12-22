import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Scene } from 'three'
import { species, chooseSpecies, proportions, grownWithin, MARGIN, PICTURE, MAX_NEAR } from '../src/render/species.js'
import { canopy, plant } from '../src/render/trees.js'
import { patch } from '../src/render/grass.js'

const table=JSON.parse(readFileSync(new URL('../public/assets/grove.json',import.meta.url)))
const file=readFileSync(new URL('../public/assets/grove.bin',import.meta.url))
const data=file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength)

test('every scanned tree has closed index ranges, unit normals and bark',()=>{
  assert.deepEqual(Object.keys(table),species.map(s=>s.name))
  for(const {name} of species){
    const t=table[name]
    const index=new Uint16Array(data,t.index,t.triangles*3)
    assert.ok(index.every(i=>i<t.vertices),name)
    const normal=new Int8Array(data,t.normal,t.vertices*4)
    for(let i=0;i<t.vertices;i++){
      const length=Math.hypot(normal[i*4],normal[i*4+1],normal[i*4+2])/127
      assert.ok(Math.abs(length-1)<.03,name)
    }
    assert.ok(t.bark.every(v=>v>.01&&v<.3))
    assert.ok(t.clusters>200)
  }
})

test('timber stands on the ground and the sprigs hang inside the crown',()=>{
  for(const {name,tall} of species){
    const t=table[name],position=new Int16Array(data,t.position,t.vertices*3)
    let low=1,high=-1
    for(let i=1;i<position.length;i+=3){
      low=Math.min(low,position[i]/32767*1.2)
      high=Math.max(high,position[i]/32767*1.2)
    }
    assert.ok(low<.02&&low>-.1,name+' '+low)
    assert.ok(high>.4*tall&&high<1.03*tall,name+' '+high)
    const cluster=new Int16Array(data,t.cluster,t.clusters*12)
    for(let i=0;i<t.clusters;i++){
      const [x,y,z,r]=cluster.subarray(i*12,i*12+4)
      assert.ok(y>0&&y/32767<tall*1.02)
      assert.ok(Math.hypot(x,z)/32767<.62)
      assert.ok(r>0&&r/32767<.25)
    }
  }
})

test('species follow the habitat and keep the surveyed height',()=>{
  assert.equal(chooseSpecies('scrub',9,9,.5),7)
  assert.equal(chooseSpecies(undefined,1.4,2,.5),7)
  for(let pick=0;pick<1;pick+=.01){
    assert.ok(chooseSpecies('pine',12,8,pick)<3)
    const row=chooseSpecies(undefined,11,9,pick,true)
    assert.ok(species[row])
    const {tall,across}=proportions(row,11,9)
    assert.ok(Math.abs(tall*species[row].tall-11)<1e-9)
    assert.ok(across>=.76*tall-1e-9&&across<=1.34*tall+1e-9)
  }
  const pines=coastal=>Array.from({length:100},(_,i)=>chooseSpecies(undefined,11,10,i/100,coastal)).filter(r=>r<3).length
  assert.ok(pines(false)>pines(true)+15)
})

test('a planted tree is the same on every visit',()=>{
  const lists=[0,1].map(()=>{
    const scene=new Scene(),stand=canopy()
    plant(scene,{x:12,y:1,z:-80,h:9,w:7})
    stand.oak({x:3,y:0,z:-9},8,9)
    stand.spray({x:5,y:1,z:-9},.8,.5)
    stand.finish(scene)
    return scene.userData.trees
  })
  assert.deepEqual(lists[0],lists[1])
  assert.equal(lists[0].length,3)
  assert.ok(lists[0].every(t=>Object.values(t).every(Number.isFinite)))
  assert.ok(MAX_NEAR>=20)
})

test('a patch of grass holds whole blades inside its cell',()=>{
  for(const joints of [1,2]){
    const g=patch(40,joints,91),per=joints*2+1
    assert.equal(g.index.count,40*g.userData.perBlade)
    assert.ok(g.index.array.every(i=>i<40*per))
    assert.ok(g.attributes.root.array.every(v=>v>=0&&v<1))
    for(let i=0;i<40;i++){
      const tips=[]
      for(let k=0;k<per;k++)if(g.attributes.blade.getY(i*per+k)===1)tips.push(k)
      assert.deepEqual(tips,[per-1])
      // A blade never shares a corner with its neighbour.
      const own=g.index.array.slice(i*g.userData.perBlade,(i+1)*g.userData.perBlade)
      assert.ok(own.every(v=>Math.floor(v/per)===i))
    }
  }
})

test('no tree is shown by a picture that would have to be enlarged',()=>{
  for(const height of [360,720,1080,2160])for(const fov of [12,24,36,55]){
    const pixel=2*Math.tan(fov*Math.PI/360)/height,zoom=Math.tan(Math.PI/10)/Math.tan(fov*Math.PI/360)
    for(const [across,tall] of [[4,3],[9,12],[14,21],[24,18]]){
      const texel=Math.max(across,tall)*MARGIN/PICTURE
      assert.ok(texel<=pixel*grownWithin(across,tall,zoom,pixel)*1.0001)
    }
  }
  // A small window needs less of the grove than a large one.
  assert.ok(grownWithin(14,21,1,.0018)<grownWithin(14,21,1,.0006))
})

test('no trunk is orange, near or far',async()=>{
  const {weathered}=await import('../src/render/trees.js')
  const {readFileSync}=await import('node:fs')
  const table=JSON.parse(readFileSync(new URL('../public/assets/grove.json',import.meta.url)))
  for(const [name,{bark}] of Object.entries(table)){
    const [r,g,b]=weathered(bark)
    assert.ok(r/b<1.95 && r>g && g>b,`${name} ${(r/b).toFixed(2)}`)
    // Greying keeps the wood as light or dark as the scan.
    const light=c=>.3*c[0]+.6*c[1]+.1*c[2]
    assert.ok(Math.abs(light([r,g,b])/light(bark)-1)<.03,name)
  }
})
