import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {deck,peakedTent,suite} from '../src/render/marquee.js'
import {CANVAS,built,finishOf} from '../src/render/built.js'

function pitch(build,options){
  const parts=[]
  const places=build((color,geometry)=>parts.push([color,geometry]),options)
  const box=new T.Box3(),own=new T.Box3()
  let triangles=0
  for(const [color,g] of parts){
    assert.equal(typeof color,'number')
    assert.deepEqual(Object.keys(g.attributes).sort(),['normal','position','uv'],'every part can be merged')
    const {position,normal}=g.attributes
    for(const i of g.index.array)assert.ok(i<position.count)
    assert.ok(position.array.every(Number.isFinite))
    for(let i=0;i<normal.count;i++)assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-3)
    box.union(own.setFromBufferAttribute(position))
    triangles+=g.index.count/3
  }
  return {parts,places,box,triangles}
}

test('a tent fits its pitch, repeats exactly and stays light',()=>{
  for(const width of [6,9.1])for(const open of [true,false]){
    const a=pitch(peakedTent,{width,open,seed:7}),b=pitch(peakedTent,{width,open,seed:7})
    assert.ok(a.triangles<4200,`${a.triangles} triangles`)
    assert.equal(a.parts.length,b.parts.length)
    a.parts.forEach(([,g],i)=>assert.deepEqual(g.attributes.position.array,b.parts[i][1].attributes.position.array))
    // The roof may overhang by a hand, the ropes by less than two metres.
    const roof=new T.Box3()
    for(const [color,g] of a.parts)if(color===CANVAS)roof.union(new T.Box3().setFromBufferAttribute(g.attributes.position))
    assert.ok(roof.max.x<width/2+.2 && roof.min.x>-width/2-.2)
    assert.ok(a.box.max.x<width/2+1.8)
    assert.ok(roof.max.y>width*.3+2.6 && roof.max.y<width*.4+3.4)
  }
})

test('guests of a suite stand on its floors, behind the rail and apart',()=>{
  for(const levels of [1,2])for(const width of [8.1,17,39]){
    const {places,box,triangles}=pitch(suite,{width,levels,seed:width*31})
    assert.ok(triangles<width*levels*420,`${triangles} triangles`)
    assert.ok(places.length>width*levels*.25)
    assert.equal(new Set(places.map(p=>p.y)).size,levels)
    for(const p of places){
      assert.ok(Math.abs(p.x)<width/2-.3 && p.z<4.1 && p.z>3)
      assert.ok(p.y>.3 && p.y<box.max.y-2.2,'room to stand')
    }
    for(let i=0;i<places.length;i++)for(let j=0;j<i;j++){
      const a=places[i],b=places[j]
      assert.ok(a.y!==b.y || Math.hypot(a.x-b.x,a.z-b.z)>.5)
    }
  }
})

test('tent cloth is a single sheet that lets some sun through',()=>{
  assert.equal(finishOf(CANVAS),'CANVAS')
  const material=built(new T.MeshStandardMaterial({color:CANVAS}))
  assert.equal(material.side,T.DoubleSide)
  const shader={...T.ShaderLib.standard,uniforms:{}}
  material.onBeforeCompile(shader)
  assert.match(shader.fragmentShader,/behind/)
})

test('guests of a viewing deck stand under its roof and inside its rails',()=>{
  for(const [width,depth,foot] of [[10,8.3,5],[11.2,10.8,4],[11.3,13.4,7]]){
    const options={width,depth,floor:0,foot,seed:5},{places,box,triangles}=pitch(deck,options)
    assert.ok(triangles<8000,`${triangles} triangles`)
    assert.ok(places.length>8)
    for(const p of places){
      assert.ok(Math.abs(p.x)<width/2-.3&&Math.abs(p.z)<depth/2-.3)
      assert.ok(p.y>=0&&p.y<box.max.y-2.2,'room to stand')
    }
    for(let i=0;i<places.length;i++)for(let j=0;j<i;j++){
      assert.ok(Math.hypot(places[i].x-places[j].x,places[i].z-places[j].z)>.3,'nobody stands inside another')
    }
    // The scaffold reaches the lowest ground and goes no deeper than a foot.
    assert.ok(box.min.y<-foot+.25&&box.min.y>-foot-.3)
    assert.deepEqual(pitch(deck,options).places,places)
  }
})
