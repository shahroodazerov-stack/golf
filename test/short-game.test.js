import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { clubs, launch, RADIUS, simulate, YARD } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'

const green={
  height:()=>0,normal:(x,z,n)=>n.set(0,1,0),
  surface:()=> 'Green',pin:new Vector3(0,0,-100)
}
const origin=new Vector3(0,RADIUS,0)
const strike=(type,power,loft=0,lie=1)=>launch({club:clubs[12],type,power,loft,lie})
const play=(...params)=>simulate(origin,strike(...params),green)

test('adding loft to a pitch or splash takes distance off the stock shot',()=>{
  for(const type of ['Pitch','Splash']){
    for(const lie of [1,.78,.72]){
      let previous=Infinity
      for(const loft of [-8,0,5.1,8,10.525,12]){
        const ball=play(type,1,loft,lie)
        assert.ok(ball.distance<previous,type+' at '+loft)
        previous=ball.distance
      }
    }
  }
})

test('a soft pitch releases smoothly across the transition from two hops to three',()=>{
  for(const [type,loft,lie,start] of [
    ['Pitch',-8,1,.21],['Pitch',0,1,.16],['Pitch',-8,.72,.29],
    ['Splash',0,1,.21],['Splash',-8,.72,.69]
  ]){
    let previous=play(type,start,loft,lie)
    for(let i=1;i<=36;i++){
      const ball=play(type,start+.005*i,loft,lie)
      assert.ok(ball.distance>previous.distance && ball.distance-previous.distance<YARD)
      previous=ball
    }
  }
})

test('a buried ball builds speed and spin gradually as the club clears the sand',()=>{
  const splash=power=>strike('Splash',power,0,.72)
  let previous=0
  for(let i=1;i<=200;i++){
    const {v,spin}=splash(i/200)
    assert.ok(v.length()>previous && v.length()-previous<.4)
    assert.ok(spin*RADIUS<2.3*v.length())
    previous=v.length()
  }
  const low=splash(.5),clean=splash(.81)
  assert.ok(low.spin<clean.spin*.25)
  assert.ok(low.v.distanceTo(strike('Splash',.5,0,.72001).v)<.001)
})

test('both filmed bunker shots can be played from the twelfth with live controls',()=>{
  const saved=new Replay(new Round()).checkpoints
  const index=shots.findIndex(s=>s.contact===25766.5)
  const r=new Round(12)
  r.origin=saved[index].origin.clone()
  r.strokes=1
  r.prepare()
  for(const i of [index,index+1]){
    assert.equal(r.type,'Splash')
    const {offset,power,loft}=shots[i]
    r.adjust(offset,power-r.power,0,loft)
    r.begin()
    r.tick(.1)
    r.release()
    r.tick(20)
    assert.equal(r.state,'result')
    assert.ok(r.ball.position.distanceTo(r.predicted.position)<1e-9)
    assert.ok(r.ball.position.distanceTo(saved[i].predicted.position)<1e-9)
    if(i===index){
      assert.equal(r.ball.lie,'Bunker')
      assert.ok(r.ball.distance>YARD && r.ball.distance<1.3*YARD)
      r.advance()
    }
  }
  assert.equal(r.ball.phase,'holed')
  assert.equal(r.resultName,'Par')
})
