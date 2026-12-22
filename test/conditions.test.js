import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Vector3 } from 'three'
import { Course,random } from '../src/game/course.js'
import { BallFlight,RADIUS,YARD,clubs,launch } from '../src/game/physics.js'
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

test('live greens hold wedges, release long irons and answer to firmness',()=>{
  // A level green, so only the club and the ground decide.
  const level={number:1,coast:0,sea:-50,wind:new Vector3(),pin:new Vector3(0,0,-900),
    height:()=>0,normal:(x,z,n=new Vector3())=>n.set(0,1,0),surface:(x,z)=>z>-20?'Fairway':'Green'}
  const release=(index,ground)=>{
    const day=new Day(level,{wind:'calm',ground,seed:1})
    day.wind.set(0,0,0)
    day.speed=0
    const ball=play(new Vector3(0,RADIUS,0),launch({club:clubs[index],open:true}),{course:level,day,cup:false})
    return (-ball.position.z-ball.carry)/.3048
  }
  for(const index of [2,4,6,9,11,12]){
    const [soft,normal,firm]=['soft','normal','firm'].map(ground=>release(index,ground))
    assert.ok(soft<normal&&normal<firm,`${clubs[index].name}: ${[soft,normal,firm].map(x=>x.toFixed(1))}`)
  }
  const [three,seven,lob]=[2,6,12].map(i=>release(i,'normal'))
  assert.ok(three>22&&three<45,`3 iron ${three}`)
  assert.ok(seven>8&&seven<20,`7 iron ${seven}`)
  assert.ok(Math.abs(lob)<4,`60° ${lob}`)
  // Backspin draws a full lob wedge back from its mark on a wet green.
  assert.ok(release(12,'soft')<0)
})

test('a live ball that comes down inside the rim drops straight in',()=>{
  const day=new Day(course,{wind:'calm',seed:1})
  const land=(across,options)=>{
    const v=new Vector3(0,-6.4,-4.8),origin=course.pin.clone().add(new Vector3(across,RADIUS,0)).addScaledVector(v,-.05)
    return play(origin,{v,spin:300,tilt:0,wind:new Vector3()},{day,...options})
  }
  assert.equal(land(0).phase,'holed')
  assert.equal(land(.04).bounces,0)
  assert.equal(land(.2).phase,'rest')
  assert.ok(land(0,{cup:false}).bounces>0)
})

test('a live splash carries farther with every bit of swing, and the filmed one is untouched',()=>{
  const flat={height:()=>0,normal:(x,z,n)=>n.set(0,1,0),surface:()=>'Green',pin:new Vector3(0,0,-900),sea:-50,coast:0,wind:new Vector3(),number:1}
  const day=new Day(flat,{wind:'calm',seed:1})
  day.speed=0
  day.wind.set(0,0,0)
  const carry=power=>{
    const shot=launch({club:clubs[12],type:'Splash',power,lie:.72,open:true})
    const ball=new BallFlight(new Vector3(0,RADIUS,0),shot,flat,{cup:false,day})
    for(let i=0;i<2e4&&!ball.done;i++)ball.step()
    return ball.carry/YARD
  }
  const list=[.2,.4,.6,.8,1].map(carry)
  assert.ok(list[0]>2&&list[0]<8,`${list[0]} yards for a fifth of a swing`)
  assert.ok(list[4]>24&&list[4]<32,`${list[4]} yards at full power`)
  for(let i=1;i<list.length;i++)assert.ok(list[i]-list[i-1]>3&&list[i]-list[i-1]<9,list.join())
  // The two splashes of the replay leave at the measured pace.
  const filmed=launch({club:clubs[12],type:'Splash',power:.5,lie:.72}).v.length()
  assert.ok(filmed<2)
})
