import test from 'node:test'
import assert from 'node:assert/strict'
import { Round } from '../src/game/round.js'
import { SwingStick } from '../src/game/gesture.js'
import { choices,loadRound,loadSettings,recordBest,saveRound } from '../src/game/settings.js'
import { Governor,steps } from '../src/render/governor.js'
import { blinkAt,enliven } from '../src/render/life.js'
import { shotPose } from '../src/render/swing.js'
import { divot,marks } from '../src/render/debris.js'

const conditions={wind:'breezy',ground:'normal',green:'normal',seed:8}
const land=r=>{
  for(let i=0;i<4000&&r.state!=='result'&&r.state!=='complete';i++)r.tick(.05)
}

test('the forecast after the strike is the flight that follows, and a seed repeats a round',()=>{
  const ends=[0,1].map(()=>{
    const r=new Round(4,conditions),path=[]
    for(let stroke=0;stroke<3&&r.hole===4;stroke++){
      r.fire()
      r.tick(r.windup+.02)
      const plan=r.predicted
      land(r)
      assert.ok(plan.position.distanceTo(r.ball.position)<1e-6)
      path.push(...r.ball.position.toArray())
      r.advance()
    }
    return path
  })
  assert.deepEqual(ends[0],ends[1])
})

test('a round survives being saved, and damaged records are ignored',()=>{
  const kept=new Map()
  globalThis.localStorage={getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,v),removeItem:k=>kept.delete(k)}
  try{
    const r=new Round(1,conditions)
    r.fire()
    r.tick(r.windup+.02)
    land(r)
    r.advance()
    saveRound(r.save())
    const copy=new Round(1,{seed:1})
    copy.restore(loadRound())
    for(const key of ['hole','strokes','lie'])assert.equal(copy[key],r[key])
    assert.ok(copy.origin.distanceTo(r.origin)<1e-9)
    assert.deepEqual(copy.read,r.read)
    assert.equal(copy.day.speed,r.day.speed)
    for(const bad of ['{','null','{"hole":40}','{"hole":2,"strokes":1,"scores":[],"history":[],"origin":[1,null,2],"conditions":{"seed":1}}']){
      kept.set('golf.round',bad)
      assert.equal(loadRound(),null)
    }
    kept.set('golf.settings','{"wind":"hurricane","skill":"pro","toString":"x"}')
    const settings=loadSettings()
    assert.equal(settings.wind,choices.wind.value)
    assert.equal(settings.skill,'pro')
    assert.deepEqual(Object.keys(settings),Object.keys(choices))
    assert.deepEqual(recordBest(-3),{best:-3,record:true})
    assert.deepEqual(recordBest(1),{best:-3,record:false})
    assert.deepEqual(recordBest(-5),{best:-5,record:true})
  }finally{delete globalThis.localStorage}
  assert.equal(loadRound(),null)
})

test('a hand-drawn swing reads depth, tempo and path',()=>{
  const at=(x,y,t)=>({pointerId:1,clientX:x,clientY:y,timeStamp:t})
  const swing=(drift,ms)=>{
    const stick=new SwingStick(at(0,0,0),50)
    for(let i=1;i<=10;i++)assert.equal(stick.move(at(0,i*7,i*60)),null)
    const depth=stick.depth
    for(let i=1;i<=8;i++){
      const stroke=stick.move(at(drift*i/8,70-i*12,600+ms*i/8))
      if(stroke)return {...stroke,depth}
    }
  }
  const straight=swing(0,240),slice=swing(30,240),slow=swing(0,900)
  assert.ok(straight.depth>.8&&straight.depth<1)
  assert.ok(Math.abs(straight.path)<1e-9&&Math.abs(straight.face)<1e-9)
  assert.ok(slice.path>4)
  assert.ok(slow.tempo>2*straight.tempo)
  // A second finger may not take over the stroke.
  const stick=new SwingStick(at(0,0,0),50)
  assert.equal(stick.move({...at(0,60,50),pointerId:2}),null)
  assert.equal(stick.drawn,false)
})

test('irons cut a divot past the ball, putts and drivers do not',()=>{
  const r=new Round(1,conditions)
  assert.equal(divot({...r,ball:{launchYaw:0},club:{index:0},lie:'Tee Box',type:'Full',power:1}),null)
  r.fire()
  r.tick(r.windup+.02)
  land(r)
  for(const [x,z,heading,size] of marks(r)){
    assert.ok([x,z,heading,size].every(Number.isFinite))
    assert.ok(size>-.06&&size<.2)
  }
  const cut=divot({ball:{launchYaw:0},putt:false,type:'Full',club:{index:7},lie:'Fairway',power:1,aim:0})
  assert.ok(cut.size>.08&&cut.size<.16)
  assert.equal(divot({ball:{},putt:true,type:'Full',club:{index:13},lie:'Green',power:.2,aim:0}),null)
})

test('auto graphics ease off under load, ignore stalls and return with patience',()=>{
  const run=(g,ms,seconds)=>{
    let last=null
    for(let t=0;t<seconds*1000;t+=ms)last=g.sample(ms)??last
    return last
  }
  const g=new Governor()
  assert.equal(run(g,16.7,20),null)
  // One long stall is not a slow machine.
  g.sample(900)
  assert.equal(run(g,16.7,10),null)
  assert.equal(g.level,0)
  assert.ok(run(g,30,8).scale<1)
  const level=g.level
  assert.ok(level>0)
  run(g,16.7,10)
  assert.equal(g.level,level)
  run(g,16.7,14)
  assert.equal(g.level,level-1)
  // The step up fails, so the next attempt waits longer.
  run(g,30,6)
  assert.equal(g.level,level)
  run(g,16.7,22)
  assert.equal(g.level,level)
  const slow=new Governor()
  run(slow,240,30)
  assert.equal(slow.level,steps.length-1)
  assert.equal(slow.sample(NaN),null)
})

test('idle motion is small, repeats for a clock and keeps the hands on the club',()=>{
  const r=new Round(1,conditions)
  const height=r.course.height(r.origin.x,r.origin.z)
  for(let t=0;t<24;t+=.37){
    r.time=t
    const rest=shotPose(r,r.swingTime,height)
    const a=enliven(shotPose(r,r.swingTime,height),r,{live:true}),b=enliven(shotPose(r,r.swingTime,height),r,{live:true})
    assert.deepEqual(a.headQ.toArray(),b.headQ.toArray())
    assert.ok(a.pelvis.distanceTo(rest.pelvis)<.012)
    assert.ok(a.grip.distanceTo(rest.grip)<.03)
    assert.ok(a.torsoQ.angleTo(rest.torsoQ)<.11)
    for(const k of ['torsoQ','neckQ','headQ'])assert.ok(Math.abs(a[k].length()-1)<1e-6)
  }
  let shut=0
  for(let t=0;t<60;t+=.02)shut+=blinkAt(t)>.5
  assert.ok(shut*.02>1&&shut*.02<6)
})

test('the caddie keeps the suggested tee shot out of the sea',()=>{
  for(const ground of ['normal','firm'])for(const wind of ['course','strong'])for(const hole of [6,8,10,18]){
    const round=new Round(hole,{wind,ground,green:'normal',seed:7})
    assert.ok(round.safe(round.predicted),`${hole} ${wind} ${ground}: ${round.predicted.lie}`)
    assert.ok(round.plannedDistance>120)
  }
})
