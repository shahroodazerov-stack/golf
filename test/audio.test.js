import assert from 'node:assert/strict'
import test from 'node:test'
import { rate,synthesize } from '../src/audio/synthesis.js'
import { Sound } from '../src/audio/sound.js'
import { Round } from '../src/game/round.js'

const level=x=>Math.sqrt(x.reduce((sum,v)=>sum+v*v,0)/x.length)

test('procedural sound is finite stereo PCM with a low ambient floor and sharp transients',()=>{
  for(const name of ['wind','coast','wood','iron','driver','putt','cup','swing','gallery','splash','bounce','leaves','wood-hit','stick']){
    const [left,right]=synthesize(name)
    assert.equal(left.length,right.length)
    assert.notDeepEqual(left,right,name)
    for(const samples of [left,right]){
      assert.ok(samples.every(x=>Math.abs(x)<1),name)
      const rms=level(samples)
      assert.ok(rms>.0008 && rms<.09,name)
      if(name==='wind')assert.ok(rms<.005)
      if(name==='driver')assert.ok(level(samples.subarray(0,.01*rate))>.1)
      if(name==='swing')assert.ok(level(samples.subarray(.11*rate,.19*rate))>4*level(samples.subarray(0,.06*rate)))
      if(name==='gallery')assert.ok(level(samples.subarray(rate,2*rate))>2*level(samples.subarray(4*rate)))
    }
  }
})

test('each round event is consumed once, with separate windup, contact and delayed applause',()=>{
  const events=[]
  const sound=Object.assign(Object.create(Sound.prototype),{
    enabled:true,context:{},coastal:false,play:(...args)=>events.push(args)
  })
  const r=new Round()
  r.fire()
  sound.tick(r)
  assert.equal(events[0][0],'swing')
  assert.ok(events[0][2]>0 && events[0][2]<r.windup)
  r.tick(r.windup)
  sound.tick(r)
  assert.deepEqual(events.map(e=>e[0]),['swing','wood','gallery'])
  assert.ok(events[2][2]>1)
  sound.tick(r)
  assert.equal(events.length,3)
  r.tick(30)
  sound.tick(r)
  assert.ok(events.some(e=>e[0]==='bounce'))
  assert.equal(r.events.length,0)
})

test('closing cue starts under the applause, swells on the pack and resolves to the lobby beat',()=>{
  const stereo=synthesize('closing')
  for(const samples of stereo){
    assert.equal(samples.length,Math.round(1046*rate/30))
    assert.ok(samples.every(x=>Number.isFinite(x)&&Math.abs(x)<1))
    const part=(a,b)=>level(samples.subarray(Math.round(a*rate),Math.round(b*rate)))
    assert.equal(part(0,2),0)
    assert.ok(part(18.9,20)>part(4,5))
    assert.ok(part(25.3,26)>part(26.9,27.2)*4)
    assert.ok(part(31,34)>.017)
  }
})

test('a late replay entry schedules only one music source at the matching sample',()=>{
  const calls=[]
  const source={stop(){calls.push('stop')}}
  const s=Object.assign(Object.create(Sound.prototype),{
    enabled:true,context:{},coastal:true,environment(){},
    play(...args){calls.push(args);return source}
  })
  const r={events:[],replay:{frame:41685},hole:18,strokes:5,course:{coast:-1}}
  s.tick(r)
  r.replay.frame++
  s.tick(r)
  assert.deepEqual(calls,[['closing',1,0,1,false,26.5]])
  r.replay.frame=40912
  s.tick(r)
  assert.equal(calls[1],'stop')
})

test('mute during a pending resume wins when the context becomes ready',async t=>{
  const doc=globalThis.document
  globalThis.document={hidden:false}
  t.after(()=>{if(doc)globalThis.document=doc;else delete globalThis.document})
  let resume
  const context={
    state:'suspended',
    resume(){return new Promise(resolve=>{resume=()=>{this.state='running';resolve()}})},
    async suspend(){this.state='suspended'}
  }
  const sound=Object.assign(Object.create(Sound.prototype),{context,enabled:true,playing:new Set()})
  sound.sync()
  const pending=sound.pending
  sound.toggle()
  assert.equal(sound.enabled,false)
  resume()
  await pending
  await sound.pending
  assert.equal(context.state,'suspended')
  assert.equal(sound.pending,null)
})
