import test from 'node:test'
import assert from 'node:assert/strict'
import { Round } from '../src/game/round.js'
import { AimDrag, SwingPress } from '../src/game/gesture.js'

const event=(x,y,extra={})=>({pointerId:2,pointerType:'touch',clientX:x,clientY:y,...extra})
const setup=()=>{
  const club=new Round()
  club.changeClub(13)
  club.power=.14
  return club
}

test('a horizontal drag holds putt power while crossing the tap threshold',()=>{
  const r=setup(),start=r.aim
  const drag=new AimDrag(event(50,90),r,360,640)
  drag.apply(event(54,86),r)
  assert.equal(drag.moved,false)
  drag.apply(event(80,86,{pointerId:1}),r)
  assert.equal(drag.moved,false)
  drag.apply(event(65,87),r)
  assert.ok(drag.moved)
  assert.equal(r.power,.14)
  assert.ok(r.aim>start)
  drag.apply(event(50,90),r)
  assert.equal(r.aim,start)
  assert.equal(drag.moved,true)
})

test('putt speed changes smoothly beyond the dead zone, with or without intermediate moves',()=>{
  const r=setup(),other=setup()
  const d=new AimDrag(event(50,90),r,740,360)
  const e=new AimDrag(event(50,90),other,740,360)
  d.apply(event(50,83),r)
  assert.ok(r.power>.14&&r.power<.1404)
  d.apply(event(51,73),r)
  d.apply(event(69,57),r)
  e.apply(event(69,57),other)
  assert.ok(Math.abs(r.power-other.power)<1e-12)
  assert.ok(Math.abs(r.aim-other.aim)<1e-12)
})

test('holding a key without drawing a frame uses the same power as the rendered meter',()=>{
  const r=new Round(),other=new Round()
  const key=new SwingPress(r),mouse=new SwingPress(other)
  key.begin('Space',10)
  mouse.begin('meter-1',10)
  other.tick(.12)
  mouse.sync(440)
  const power=other.releasePower
  key.end('Space',440)
  mouse.end('meter-1',440)
  assert.equal(r.power,power)
  assert.equal(other.power,power)
  assert.equal(power,.485)
  assert.equal(r.state,'swing')
})

test('unrelated releases, capture loss and late keyups cannot take a shot',()=>{
  const r=new Round(),press=new SwingPress(r)
  press.begin('Space',10)
  press.end('meter-2',400)
  assert.equal(r.state,'charge')
  press.cancel()
  assert.equal(r.state,'aim')
  press.end('Space',550)
  assert.equal(r.state,'aim')
  press.begin('meter-2',700)
  r.tick(.48)
  press.end('meter-2',815)
  assert.equal(r.state,'swing')
  assert.equal(r.power,.97)
})
