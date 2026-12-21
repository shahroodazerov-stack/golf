import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Scene,Texture,Vector3} from 'three'
import {buildPlayer,Golfer} from '../src/render/golfer.js'
import {Round} from '../src/game/round.js'
import {Replay,shots} from '../src/game/replay.js'
import {shotPose} from '../src/render/swing.js'

const source=new URL('../public/assets/',import.meta.url)
const rig=JSON.parse(readFileSync(new URL('player.json',source)))
const bin=readFileSync(new URL('player.bin',source))
const asset=buildPlayer(rig,bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),new Texture())
const actor=new Golfer(new Scene(),asset)
const round=new Round(),replay=new Replay(round)

function stroke(number){
  replay.seek(Math.floor(shots[number-1].contact))
  const {origin,aim,club,type,power,course}=round
  const ground=course.height(origin.x,origin.z)-(type==='Splash'?.27:0)
  return frame=>{
    const t=frame/30
    actor.update(origin,aim,club,type,t,power,ground,shotPose(round,t,ground),course)
    actor.root.updateMatrixWorld(true)
    // Use the physical end caps, including the offset three-wood heel.
    const grip=actor.club.children.find(part=>['club-grip','putter-grip'].includes(part.material.customProgramCacheKey()))
    const pos=grip.geometry.attributes.position
    const end=i=>new Vector3().fromBufferAttribute(pos,i).applyMatrix4(grip.matrixWorld)
    const start=end(0),axis=end(pos.count-1).sub(start)
    const length=axis.length()
    return {start,length,axis:axis.normalize()}
  }
}

test('both palms stay seated through the strike without a wrist flip',()=>{
  for(const number of [1,2,3,8,12,23,30,31,39,44,45,55,62]){
    const apply=stroke(number),previous={}
    for(let tick=-18*8;tick<=8*8;tick++){
      const {start,axis}=apply(tick/8)
      const label='stroke '+number+' at '+tick/8
      const centers=[]
      for(const [side,hand] of Object.entries(actor.hands)){
        const center=hand.closed.getWorldPosition(new Vector3())
        centers.push(center)
        assert.ok(center.clone().sub(start).projectOnPlane(axis).length()<1e-6,label)
        const q=hand.bone.quaternion.clone().multiply(hand.closed.quaternion)
        if(previous[side])assert.ok(previous[side].angleTo(q)<15*Math.PI/180,label)
        previous[side]=q
      }
      // Vertical scaling of the figure shortens the 76 mm span.
      const span=centers[0].distanceTo(centers[1])
      assert.ok(span>.0688&&span<.07601,label)
    }
  }
})

test('the forearm skin and cuffs clear the rubber and shaft at the closest passes',()=>{
  const skin=actor.root.children.find(part=>part.isSkinnedMesh&&part.material===actor.materials.skin)
  const {skinIndex,skinWeight}=skin.geometry.attributes
  const indices=[]
  for(let i=0;i<skinIndex.count;i++){
    for(let j=0;j<4;j++){
      const bone=rig.names[skinIndex.getComponent(i,j)]
      if((bone==='lowerL'||bone==='lowerR')&&skinWeight.getComponent(i,j)>.2){
        indices.push(i)
        break
      }
    }
  }
  assert.ok(indices.length>600)
  const p=new Vector3()
  for(const [number,frame] of [[8,18],[12,-1],[30,.5],[31,2],[39,-1.3],[44,-2],[55,.2]]){
    const apply=stroke(number)
    for(let i=-8;i<=8;i++){
      const {start,length,axis}=apply(frame+i/8)
      const radius=round.type==='Putt'?.016:.0148
      const check=point=>{
        const h=point.sub(start).dot(axis)
        if(h<0)return
        const d=point.addScaledVector(axis,-h).length()
        assert.ok(d>(h<=length?radius:.0075),'stroke '+number+' at '+(frame+i/8))
      }
      for(const j of indices)check(skin.getVertexPosition(j,p).applyMatrix4(skin.matrixWorld))
      for(const hand of Object.values(actor.hands)){
        const cuff=hand.band?.visible?hand.band:hand.bareWrist
        const pos=cuff.geometry.attributes.position
        for(let j=0;j<pos.count;j++)check(p.fromBufferAttribute(pos,j).applyMatrix4(cuff.matrixWorld))
      }
    }
  }
})
