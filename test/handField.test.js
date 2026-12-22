import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {chain,ellipsoid,handField,join} from '../src/render/handField.js'
import {handMaterial} from '../src/render/hands.js'
import {buildPlayer,Golfer} from '../src/render/golfer.js'

const at=(field,x,y,z)=>{const out=new Float64Array(5);field(x,y,z,out);return out}

test('a digit measures the distance to its nearest joint or bone',()=>{
  const digit=chain([[0,0,0],[30,0,0],[30,20,0]],[8,7,6])
  assert.ok(Math.abs(at(digit,-10,0,0)[0]-2)<1e-9)
  assert.ok(Math.abs(at(digit,30,30,0)[0]-4)<1e-9)
  assert.ok(Math.abs(at(digit,15,0,12)[0]-4.5)<1e-9)
  assert.ok(Math.abs(at(digit,15,0,12)[4]-.25)<1e-9)
})

test('the smooth union never lies outside its parts and closes the crease',()=>{
  const a=Float64Array.of(1,1,0,0,0),b=Float64Array.of(1,0,1,0,0)
  assert.equal(join(a.slice(),b,8)[0],1-2)
  const far=Float64Array.of(20,0,1,0,0)
  assert.equal(join(a.slice(),far,8)[0],1)
  for(let d=-10;d<=10;d+=.5){
    const c=Float64Array.of(d,0,1,0,0)
    assert.ok(join(a.slice(),c,8)[0]<=Math.min(1,d)+1e-12)
  }
})

test('the skin of a hand has no steps in height across thumb and fingers',()=>{
  const field=handField({
    body:[{field:ellipsoid(0,0,0,16,42,34)},{field:ellipsoid(-6,20,16,14,22,14),soft:9}],
    fingers:[-24,-8,8,24].map(y=>chain([[0,y,-26],[4,y,-50],[-8,y,-66]],[9,8,7])),
    thumb:chain([[-4,26,14],[-14,44,0],[-16,60,-16]],[12,10,8])
  })
  for(let y=-60;y<=70;y+=2.5)for(let z=-80;z<=50;z+=2.5){
    const here=at(field,18,y,z)[0]
    assert.ok(Number.isFinite(here))
    for(const [dy,dz] of [[.05,0],[0,.05]]){
      const step=Math.abs(at(field,18,y+dy,z+dz)[0]-here)
      assert.ok(step<.25,`the field jumps by ${step.toFixed(2)} mm at ${y},${z}`)
    }
  }
})

// The shader tells parts of the hand apart by the texture column. A pixel on
// the outer edge of a part may land just below its first column.
test('every edge of a hand part keeps its own surface',()=>{
  const shader={uniforms:{},vertexShader:'',fragmentShader:'#include <color_fragment>'}
  handMaterial(false,true).onBeforeCompile(shader)
  const [,formula]=shader.fragmentShader.match(/float zone=floor\((.+?)\);/)
  const zone=x=>Math.floor(eval(formula.replace('cut.x',`(${x})`)))
  const read=name=>readFileSync(new URL('../public/assets/'+name,import.meta.url))
  const rig=JSON.parse(read('player.json')),bin=read('player.bin')
  const asset=buildPlayer(rig,bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),new T.Texture())
  const hand=new Golfer(new T.Scene(),asset).hands.L,seen=new Set()
  for(const part of [hand.band,hand.bareWrist,hand.palm]){
    const uv=part.geometry.attributes.uv
    for(let i=0;i<uv.count;i++)for(const slip of [-.01,0,.01]){
      const x=uv.getX(i),part=Math.floor(x/2+1e-6)
      seen.add(part)
      assert.equal(zone(x+slip),part,`column ${x} reads as part ${zone(x+slip)}`)
    }
  }
  assert.ok(seen.has(3)&&seen.size>1)
})
