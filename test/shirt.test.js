import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Scene,Texture,Vector3} from 'three'
import {buildPlayer,Golfer} from '../src/render/golfer.js'
import {swingPose} from '../src/render/swing.js'
import {clubs} from '../src/game/physics.js'

const asset=name=>readFileSync(new URL('../public/assets/'+name,import.meta.url))
const bytes=name=>{const b=asset(name);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}

// Cut the shirt at the top of the belt and compare it with the belt's inner
// edge, in 24 directions around the waist. Positive means an open waistband.
function opening(actor,polo,height=.088){
  actor.root.updateMatrixWorld(true)
  polo.skeleton.update()
  const toHips=actor.bones.pelvis.matrixWorld.clone().invert().multiply(polo.matrixWorld)
  const points=Array.from({length:polo.geometry.attributes.position.count},(_,i)=>polo.getVertexPosition(i,new Vector3()).applyMatrix4(toHips))
  const index=polo.geometry.index.array,reach=new Array(24).fill(0)
  for(let i=0;i<index.length;i+=3){
    const ends=[]
    for(let k=0;k<3;k++){
      const a=points[index[i+k]],b=points[index[i+(k+1)%3]]
      if((a.y-height)*(b.y-height)<0)ends.push(a.clone().lerp(b,(height-a.y)/(b.y-a.y)))
    }
    if(ends.length<2)continue
    for(let s=0;s<=6;s++){
      const p=ends[0].clone().lerp(ends[1],s/6),x=p.x,z=p.z-.019
      const bin=(Math.round(Math.atan2(x/.17,z/.12)/(2*Math.PI)*24)+24)%24
      reach[bin]=Math.max(reach[bin],Math.hypot(x,z))
    }
  }
  const belt=v=>Math.sign(v)*Math.abs(v)**.834
  return Math.max(...reach.map((r,i)=>{
    const a=i/12*Math.PI
    return Math.hypot(.143*belt(Math.sin(a)),.094*belt(Math.cos(a)))-r
  }))
}

test('the shirt stays tucked into the belt through every kind of swing',()=>{
  const built=buildPlayer(JSON.parse(asset('player.json')),bytes('player.bin'),new Texture(),JSON.parse(asset('drape.json')),bytes('drape.bin'))
  const actor=new Golfer(new Scene(),built)
  let polo
  actor.root.traverse(o=>{if(o.isSkinnedMesh&&o.geometry.attributes.position.count===built.geometry.polo.attributes.position.count)polo=o})
  for(const [c,type] of [[0,'Normal'],[4,'Normal'],[12,'Normal'],[12,'Pitch'],[12,'Chip'],[12,'Splash'],[13,'Putt']]){
    for(const time of [-1.2,-.7,-.2,0,.1,.3,.8,1.4]){
      actor.update(new Vector3(),0,clubs[c],type,time,1,0,swingPose(time,clubs[c],type,1,0))
      const gap=opening(actor,polo)
      assert.ok(gap<.004,`${clubs[c].name} ${type} at ${time}: ${(gap*1000).toFixed(1)} mm`)
    }
  }
})
