import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {ridgeTrees} from '../src/render/stone.js'

function hill(options,seed=31){
  const land=new T.PlaneGeometry(200,120,100,60).rotateX(-Math.PI/2),p=land.attributes.position
  for(let i=0;i<p.count;i++)p.setY(i,14*(1-Math.abs(p.getZ(i))/60))
  land.computeVertexNormals()
  const trees=[]
  const placed=ridgeTrees(new T.Mesh(land),0,500,seed,t=>trees.push(t),options)
  assert.equal(placed,trees.length)
  return trees
}

test('trees on a far shore keep apart, stay on the land and repeat exactly',()=>{
  const trees=hill({low:3,tall:[6,15]})
  assert.ok(trees.length>400)
  for(let i=0;i<trees.length;i++){
    assert.ok(trees[i].y>=2.4-1e-9)
    assert.ok(trees[i].h>2&&trees[i].h<20.5)
    for(let j=0;j<i;j++)assert.ok(Math.hypot(trees[i].x-trees[j].x,trees[i].z-trees[j].z)>=3.6)
  }
  assert.deepEqual(hill({low:3,tall:[6,15]}),trees)
})

test('wind keeps the first rows low and pines rise behind them',()=>{
  // Kinds come in patches, so look at many hills.
  const trees=Array.from({length:12},(_,seed)=>hill({low:3,tall:[6,15]},seed)).flat(),mean=list=>list.reduce((s,t)=>s+t.h,0)/list.length
  const front=trees.filter(t=>t.y<4.4),back=trees.filter(t=>t.y>8.6)
  const pines=list=>list.filter(t=>t.kind==='pine').length/list.length
  assert.ok(mean(back)>1.25*mean(front))
  assert.ok(pines(back)>pines(front)+.2)
})
