import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Vector3 } from 'three'
import { Course,random } from '../src/game/course.js'
import { BallFlight,RADIUS,clubs,launch } from '../src/game/physics.js'
import { Day,readLie,relief,stance,strike,winds } from '../src/game/conditions.js'
import { Grove,timber } from '../src/game/grove.js'

const course=new Course(1)
const play=(origin,shot,options={})=>{
  const ball=new BallFlight(origin,shot,options.course??course,options)
  for(let i=0;i<60000&&!ball.done;i++)ball.step()
  assert.ok(ball.done)
  return ball
}
const full=(index,extra={})=>launch({club:clubs[index],aim:0,wind:course.wind,...extra})

test('wind grows with height, gusts around its mean and repeats for a seed',()=>{
  const day=new Day(course,{wind:'strong',seed:12}),same=new Day(course,{wind:'strong',seed:12})
  const p=new Vector3(4,0,-120)
  let last=0
  for(const y of [1,5,15,30]){
    const speed=day.at(p.clone().setY(y)).length()
    assert.ok(speed>last)
    last=speed
  }
  p.setY(12)
  const mean=day.at(p).length(),air=[]
  for(let t=0;t<240;t+=.5){
    const v=day.at(p,t,new Vector3())
    assert.deepEqual(v.toArray(),same.at(p,t,new Vector3()).toArray())
    air.push(v.length())
  }
  const average=air.reduce((a,b)=>a+b)/air.length
  assert.ok(Math.abs(average-mean)<.09*mean)
  assert.ok(Math.max(...air)>1.12*mean&&Math.min(...air)<.88*mean)
  const speeds=Object.keys(winds).map(wind=>new Day(course,{wind,seed:12}).speed)
  assert.ok(speeds.every((v,i)=>!i||v>speeds[i-1]))
})

test('without conditions the recorded solver is untouched',()=>{
  const origin=course.tee.clone()
  const old=play(origin,full(4)),again=play(origin,full(4),{day:null})
  assert.deepEqual(old.position.toArray(),again.position.toArray())
  assert.ok(!old.stick&&!old.day)
})

test('soft ground stops the ball sooner than firm ground',()=>{
  // One bounce can meet a mound, so compare a fan of tee shots.
  const c=new Course(14),middle=Math.atan2(c.center(200),200)
  const [soft,normal,firm]=['soft','normal','firm'].map(ground=>{
    let roll=0
    for(let i=-3;i<=3;i++){
      const ball=play(c.tee.clone(),full(1,{aim:middle+.02*i,wind:c.wind}),{course:c,day:new Day(c,{wind:'calm',ground,seed:3}),clock:0})
      roll+=ball.distance-ball.carry
    }
    return roll
  })
  assert.ok(soft<.85*normal&&normal<.95*firm,[soft,normal,firm].join())
})

test('a lie decides pace, spin and how far the shot can wander',()=>{
  const lie=deep=>readLie({deep,mean:.62},'Rough')
  const flyer=lie(.3),usual=lie(.62),buried=lie(.95)
  assert.equal(flyer.word,'Flyer lie')
  assert.equal(buried.word,'Buried')
  assert.ok(flyer.energy>usual.energy&&usual.energy>buried.energy)
  assert.ok(flyer.spin<usual.spin&&buried.spin<usual.spin)
  assert.ok(buried.spread>usual.spread&&buried.shut>usual.shut)
  assert.equal(readLie(null,'Tee Box').percent,100)
  assert.equal(readLie({deep:.8,mean:.12},'Bunker').word,'Plugged')
})

test('slopes turn and lift the shot the way they do for a right-hander',()=>{
  const shot=()=>({v:new Vector3(0,20,-40),spin:600,tilt:0})
  const heading=s=>Math.atan2(s.v.x,-s.v.z),angle=s=>Math.atan2(s.v.y,Math.hypot(s.v.x,s.v.z))
  const flat=strike(shot(),{slope:{up:0,above:0}})
  assert.ok(Math.abs(heading(flat))<1e-9)
  assert.ok(heading(strike(shot(),{slope:{up:0,above:.12}}))<-.03)
  assert.ok(heading(strike(shot(),{slope:{up:0,above:-.12}}))>.03)
  assert.ok(angle(strike(shot(),{slope:{up:.1,above:0}}))>angle(flat)+.05)
  // A tilted plane: rising to the right of the line lifts the ball to nobody.
  const plane={normal:()=>new Vector3(-.1,1,0).normalize()}
  assert.ok(stance(plane,new Vector3(),0).above>0)
  assert.ok(stance(plane,new Vector3(),Math.PI/2).up>.09)
})

test('a ball in the sea is dropped on dry ground on the near side',()=>{
  const c=new Course(18),origin=c.tee
  let wet=0
  for(let aim=-.9;aim<.2;aim+=.05){
    const ball=play(origin.clone(),full(3,{aim,wind:c.wind}),{course:c,day:new Day(c,{seed:4}),clock:0})
    if(ball.lie!=='Water')continue
    wet++
    const drop=relief(c,ball.trail??[ball.origin,ball.position],origin)
    if(!drop)continue
    assert.ok(!['Water','Rocks','Bunker'].includes(c.surface(drop.x,drop.z)))
    assert.ok(drop.distanceTo(origin)<ball.position.distanceTo(origin))
  }
  assert.ok(wet>0)
})

const table=JSON.parse(fs.readFileSync(new URL('../public/assets/grove.json',import.meta.url)))
const file=fs.readFileSync(new URL('../public/assets/grove.bin',import.meta.url))
const data=file.buffer.slice(file.byteOffset,file.byteOffset+file.length)
const names=Object.keys(table)

test('trees stop some balls, brush others and leave the rest alone',()=>{
  const kinds=names.map(name=>timber(table[name],data))
  const z=-60,x=course.center(60),y=course.height(x,z)
  const grove=new Grove(kinds,[{x,y,z,row:5,across:12,tall:11,yaw:.4,side:-1}])
  const day=new Day(course,{seed:3,grove}),open=new Day(course,{seed:3})
  let wood=0,leaves=0,clear=0
  for(let i=0;i<60;i++){
    const origin=new Vector3(x+(i%12-5.5)*.8,0,z+16),rise=.08+.13*Math.floor(i/12)
    origin.y=course.height(origin.x,origin.z)+RADIUS
    const shot=()=>({v:new Vector3(0,Math.sin(rise),-Math.cos(rise)).multiplyScalar(50),spin:500,tilt:0,wind:course.wind})
    const ball=play(origin,shot(),{clock:i,day,dice:random(i*977+5)})
    const free=play(origin,shot(),{clock:i,day:open,dice:random(i*977+5)})
    const heard=new Set(ball.log.map(e=>e.type))
    if(heard.has('wood')){
      wood++
      assert.ok(ball.position.distanceTo(free.position)>.5)
    }else if(heard.has('leaves'))leaves++
    else{
      clear++
      // The tree still breaks the wind, so allow a little drift.
      assert.ok(ball.position.distanceTo(free.position)<9)
    }
  }
  assert.ok(wood>2&&leaves>2&&clear>2,[wood,leaves,clear].join())
  // The lee of a crown is calmer than open ground.
  const wind=new Vector3(0,0,-5)
  assert.ok(grove.shelter(new Vector3(x,y+3,z-8),wind)<grove.shelter(new Vector3(x+90,y+3,z),wind))
})

test('the flagstick saves a firm chip and rejects a hot one',()=>{
  const day=new Day(course,{seed:3})
  const roll=(speed,stick)=>{
    let holed=0,struck=0
    for(let i=0;i<24;i++){
      const origin=course.pin.clone()
      origin.z+=.5
      origin.x+=.002*(i-12)
      origin.y=course.height(origin.x,origin.z)+RADIUS
      const ball=play(origin,{v:new Vector3(0,0,-speed),spin:speed/RADIUS,tilt:0,wind:course.wind,putt:true},{day,clock:1,dice:random(i+1),stick})
      holed+=ball.phase==='holed'
      struck+=ball.log.some(e=>e.type==='stick')
    }
    return {holed,struck}
  }
  assert.ok(roll(2.4,true).holed>roll(2.4,false).holed)
  assert.ok(roll(2.4,true).struck>5)
  assert.equal(roll(5,true).holed,0)
})
