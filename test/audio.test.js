import assert from 'node:assert/strict'
import test from 'node:test'
import { rate,synthesize } from '../src/audio/synthesis.js'
import { Sound } from '../src/audio/sound.js'
import { Round } from '../src/game/round.js'

const level=x=>Math.sqrt(x.reduce((sum,v)=>sum+v*v,0)/x.length)

test('procedural sound is finite stereo PCM with a low ambient floor and sharp transients',()=>{
  for(const name of ['wind','coast','wood','iron','driver','putt','cup','swing','gallery','splash','bounce']){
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
