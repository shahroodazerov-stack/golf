import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {buildPlayer,Golfer} from '../src/render/golfer.js'
import {clubs,RADIUS} from '../src/game/physics.js'

const read=name=>readFileSync(new URL('../public/assets/'+name,import.meta.url))
const buffer=name=>{const b=read(name);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}
const asset=buildPlayer(JSON.parse(read('player.json')),buffer('player.bin'),new T.Texture(),JSON.parse(read('drape.json')),buffer('drape.bin'))

test('the collar is one closed piece with an even number of ribs on each side',()=>{
  const {collar}=asset.geometry,{position,uv,skinWeight}=collar.attributes
  assert.ok(collar.index.count/3<8000)
  for(let i=0;i<position.count;i++){
    for(let k=0;k<3;k++)assert.ok(Number.isFinite(position.getComponent(i,k)))
    let sum=0
    for(let k=0;k<4;k++)sum+=skinWeight.getComponent(i,k)
    assert.ok(Math.abs(sum-1)<1e-5)
  }
  const wide=[-1,1].map(side=>Math.max(...Array.from({length:position.count},(_,i)=>Math.sign(position.getX(i))===side?uv.getX(i):0)))
  assert.ok(Math.abs(wide[0]-wide[1])<.002,wide.join())
  // It is as thick as cloth at its lower edge, not a sheet of paper.
  const p=new T.Vector3(),q=new T.Vector3()
  let thick=Infinity
  const rows=36
  for(let i=4;i<48;i+=4){
    p.fromBufferAttribute(position,i*rows+5+6+12);q.fromBufferAttribute(position,i*rows+5+6+12+4)
    thick=Math.min(thick,p.distanceTo(q))
  }
  assert.ok(thick>.0015&&thick<.004,'thickness '+thick)
})

test('the collar goes with the shirt through a whole swing',()=>{
  const actor=new Golfer(new T.Scene(),asset)
  const part=name=>actor.root.children.find(m=>m.isSkinnedMesh&&m.geometry===asset.geometry[name])
  const collar=part('collar'),polo=part('polo')
  assert.equal(collar.morphTargetInfluences,polo.morphTargetInfluences)
  const {index}=polo.geometry,bind=polo.geometry.attributes.position,faces=[]
  for(let i=0;i<index.count;i+=3){
    const ids=[0,1,2].map(k=>index.getX(i+k))
    if(ids.every(k=>bind.getY(k)>1.44&&Math.abs(bind.getX(k))<.18))faces.push(ids)
  }
  // The outer face of the fall, away from the open front.
  const wide=36,edge=[]
  for(let half=0;half<2;half++)for(let i=8;i<=52;i+=4)edge.push(half*(53*wide+18)+i*wide+5+6+12)
  const p=new T.Vector3(),q=new T.Vector3(),n=new T.Vector3(),face=new T.Triangle()
  for(const frame of [-60,-30,-18,-6,0,8,20,45,90]){
    actor.update(new T.Vector3(0,RADIUS,0),0,clubs[4],'Full',frame/30,1,0)
    actor.root.updateMatrixWorld(true)
    const spots=new Map(),at=k=>{
      if(!spots.has(k))spots.set(k,polo.getVertexPosition(k,new T.Vector3()))
      return spots.get(k)
    }
    for(const i of edge){
      collar.getVertexPosition(i,p)
      let best=Infinity,side=0
      for(const ids of faces){
        face.set(...ids.map(at))
        const d=face.closestPointToPoint(p,q).distanceTo(p)
        if(d<best){best=d;side=q.sub(p).dot(face.getNormal(n))}
      }
      assert.ok(best<.024,`${(best*1000).toFixed(1)} mm from the shirt at ${frame}`)
      assert.ok(side<.0005,`${(side*1000).toFixed(1)} mm inside the shirt at ${frame}`)
    }
  }
})

test('no skin is left under the shirt where a shoulder could come through',()=>{
  const {skin}=asset.geometry,{position}=skin.attributes,used=[...new Set(skin.index.array)]
  const shoulder=used.filter(i=>Math.abs(position.getX(i))>.14&&Math.abs(position.getX(i))<.27&&position.getY(i)>1.42)
  assert.equal(shoulder.length,0)
  // The neck and both arms are still there.
  assert.ok(used.some(i=>Math.abs(position.getX(i))<.03&&position.getY(i)<1.5&&position.getZ(i)>.05))
  for(const side of [-1,1])assert.ok(used.some(i=>side*position.getX(i)>.31&&side*position.getX(i)<.35))
})
