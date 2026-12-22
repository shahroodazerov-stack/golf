import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Scene,Texture,Vector3} from 'three'
import {buildPlayer,Golfer} from '../src/render/golfer.js'
import {swingPose} from '../src/render/swing.js'
import {clubs} from '../src/game/physics.js'

const dir=new URL('../public/assets/',import.meta.url),bin=readFileSync(new URL('player.bin',dir))
const asset=buildPlayer(JSON.parse(readFileSync(new URL('player.json',dir))),
  bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),new Texture())

// How far every loose part has left the body, by bone and direction.
function read(g){
  const out={}
  for(const {shape,own} of g.sway.garments)for(const {bone,slot,ways,at} of own)
    ways.forEach((way,i)=>{out[[bone,ways.length>1?i:way.x>.5?'left':way.x<-.5?'right':way.z>0?'front':'back'].join(' ')]=shape[slot+i]})
  return out
}
const largest=g=>Math.max(...Object.values(read(g)))
function film(fps,wind=null,{from=-1.4,to=2.6,start=10}={}){
  const g=new Golfer(new Scene(),asset),rows=[]
  for(let i=0;i<=(to-from)*fps;i++){
    const t=from+i/fps
    g.update(new Vector3(),0,clubs[0],'Full',t,1,0,swingPose(t,clubs[0],'Full',1,0))
    g.sway.update(start+t,wind)
    rows.push({t,most:largest(g),...read(g)})
  }
  return rows
}

test('clothes hang still, fly out in the swing and come to rest',()=>{
  const rows=film(120)
  assert.equal(rows[0].most,0)
  const swing=rows.filter(r=>r.t>-.3&&r.t<.4)
  assert.ok(Math.max(...swing.map(r=>Math.max(r['torso front'],r['torso back'],r['torso left'],r['torso right'])))>.008)
  // Cloth never goes further than it is wide, and never into the body.
  for(const r of rows)for(const [k,v] of Object.entries(r))if(k!=='t')assert.ok(v>=0&&v<=.03,k+' '+v)
  assert.ok(rows.at(-1).most<.0015,'still moving '+rows.at(-1).most)
})

test('a slow screen shows the same cloth as a fast one',()=>{
  const slow=film(30),fast=film(120)
  let sum=0
  slow.forEach((r,i)=>{sum+=Math.abs(r['torso front']-fast[4*i]['torso front'])+Math.abs(r['torso back']-fast[4*i]['torso back'])})
  assert.ok(sum/slow.length/2<.0022,'apart by '+sum/slow.length/2)
})

test('wind lifts the cloth on the sheltered side and more so when it is stronger',()=>{
  const g=new Golfer(new Scene(),asset),pose=swingPose(-1.2,clubs[0],'Full',1,0)
  const blow=speed=>{
    let front=0,back=0
    g.sway.rest()
    for(let i=0;i<360;i++){
      g.update(new Vector3(),0,clubs[0],'Full',-1.2,1,0,pose)
      // Aim 0 turns the player to face +x.
      g.sway.update(i/60,(p,t,out)=>out.set(speed,0,0))
      const now=read(g)
      front+=now['torso front'];back+=now['torso back']
    }
    return {front:front/360,back:back/360}
  }
  const light=blow(3),strong=blow(7)
  assert.ok(light.front>light.back*3,JSON.stringify(light))
  assert.ok(strong.front>1.7*light.front)
  assert.ok(blow(-5).back>.004)
})

test('a cut to another place does not fling the clothes, and the film shows none of this',()=>{
  const g=new Golfer(new Scene(),asset),pose=swingPose(-1.2,clubs[0],'Full',1,0)
  g.update(new Vector3(),0,clubs[0],'Full',-1.2,1,0,pose)
  g.sway.update(1)
  g.update(new Vector3(140,2,-60),2,clubs[0],'Full',-1.2,1,2,pose)
  g.sway.update(1+1/60)
  assert.equal(largest(g),0)
  g.sway.update(1.1,(p,t,out)=>out.set(6,0,0))
  g.sway.update(1.2,(p,t,out)=>out.set(6,0,0))
  assert.ok(largest(g)>0)
  g.sway.rest()
  assert.equal(largest(g),0)
})
