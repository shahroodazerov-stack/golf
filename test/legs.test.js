import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Scene,Texture,Vector3} from 'three'
import {buildPlayer,Golfer} from '../src/render/golfer.js'
import {caddieLegs} from '../src/render/legs.js'
import {swingPose} from '../src/render/swing.js'
import {clubs} from '../src/game/physics.js'

const asset=name=>readFileSync(new URL('../public/assets/'+name,import.meta.url))
const bytes=name=>{const b=asset(name);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}
const built=buildPlayer(JSON.parse(asset('player.json')),bytes('player.bin'),new Texture(),JSON.parse(asset('drape.json')),bytes('drape.bin'))

test('the hems break over the shoes and stay off the ground',()=>{
  const actor=new Golfer(new Scene(),built),shape=built.geometry.pants.attributes.position,hem=[]
  let pants
  actor.root.traverse(o=>{if(o.isSkinnedMesh&&o.geometry.attributes.position.count===shape.count&&o.geometry.morphAttributes.position)pants??=o})
  for(let i=0;i<shape.count;i++)if(shape.getY(i)<.056+.32*(shape.getZ(i)+.075))hem.push(i)
  assert.ok(hem.length>60)
  for(const time of [-1.2,-.5,0,1.4]){
    actor.update(new Vector3(),0,clubs[4],'Normal',time,1,0,swingPose(time,clubs[4],'Normal',1,0))
    actor.root.updateMatrixWorld(true)
    pants.skeleton.update()
    let low=9
    for(const side of ['L','R']){
      const foot=actor.bones['foot'+side],p=new Vector3(),back=foot.matrixWorld.clone().invert()
      for(const i of hem){
        if(Math.sign(shape.getX(i))!==(side==='L'?1:-1))continue
        p.copy(pants.getVertexPosition(i,p)).applyMatrix4(pants.matrixWorld).applyMatrix4(back)
        // The sole is 78 mm under the ankle joint.
        low=Math.min(low,p.y+.078)
      }
    }
    assert.ok(low>.012&&low<.075,`hem at ${(low*1000).toFixed(0)} mm, ${time} s`)
  }
})

test('the caddie has whole legs with their outside out, under his shorts',()=>{
  const {legs,socks,pants}=caddieLegs(built),centre=new Vector3(),n=new Vector3(),p=new Vector3()
  for(const g of [legs,socks]){
    const {position,normal,skinIndex,skinWeight}=g.attributes,index=g.index.array
    const sides=[-1,1].map(s=>{const c=new Vector3();let k=0;for(let i=0;i<position.count;i++)if(Math.sign(position.getX(i))===s){c.x+=position.getX(i);c.z+=position.getZ(i);k++}return c.divideScalar(k)})
    let out=0
    for(let i=0;i<position.count;i++){
      const sum=[0,1,2,3].reduce((s,k)=>s+skinWeight.getComponent(i,k),0)
      assert.ok(Math.abs(sum-1)<1e-5)
      assert.ok([0,1,2,3].every(k=>skinIndex.getComponent(i,k)<built.rig.names.length))
      p.fromBufferAttribute(position,i);n.fromBufferAttribute(normal,i)
      centre.copy(sides[p.x>0?1:0]).setY(p.y)
      if(n.dot(p.sub(centre))>0)out++
    }
    assert.ok(out/position.count>.93,`${out} of ${position.count} normals look out`)
    for(const i of index)assert.ok(i<position.count)
  }
  // Shorts end above the knee, and long trousers are left alone.
  let low=9
  for(const i of pants.index.array)low=Math.min(low,pants.attributes.position.getY(i))
  assert.ok(low>.57&&low<.59)
  let trousers=9
  for(const i of built.geometry.pants.index.array)trousers=Math.min(trousers,built.geometry.pants.attributes.position.getY(i))
  assert.ok(trousers<.08)
})
