import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Day, playsLike } from '../src/game/conditions.js'
import { BallFlight, RADIUS, YARD, air, clubs, launch } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'

const flat=(cut='Fairway')=>({number:1,coast:0,sea:-50,wind:new Vector3(),pin:new Vector3(0,0,-900),
  height:()=>0,normal:(x,z,n=new Vector3())=>n.set(0,1,0),surface:()=>cut})
function hit(options,{course=flat(),ground='normal',wind=[0,0]}={}){
  const day=new Day(course,{wind:'calm',ground,seed:1})
  day.wind.set(wind[0],0,wind[1])
  day.speed=Math.hypot(...wind)
  const ball=new BallFlight(new Vector3(0,RADIUS,0),{...launch({open:true,...options}),...options.shot},course,{day,cup:false})
  for(let i=0;i<3e4&&!ball.done;i++)ball.step()
  return {ball,angle:ball.descent*180/Math.PI,side:ball.landing.x/YARD,carry:ball.carry/YARD,peak:(ball.apex-RADIUS)/YARD,run:(ball.distance-ball.carry)/YARD}
}

// PGA Tour averages published by TrackMan: ball speed in mph, launch in
// degrees, spin in rpm, then height and carry in yards and landing angle.
const tour=[
  ['Driver',167,10.9,2686,32,275,38],['3 wood',158,9.2,3655,30,243,43],['5 wood',152,9.4,4350,31,230,47],
  ['3 iron',142,10.4,4630,27,212,46],['4 iron',137,11,4836,28,203,48],['5 iron',132,12.1,5361,31,194,49],
  ['6 iron',127,14.1,6231,30,183,50],['7 iron',120,16.3,7097,32,172,50],['8 iron',115,18.1,7998,31,160,50],
  ['9 iron',109,20.4,8647,30,148,51],['PW',102,24.2,9304,29,136,52]
]

test('a live ball flies as far, as high and as steeply as radar measured on tour',()=>{
  for(const [name,mph,launchAngle,rpm,height,carry,land] of tour){
    const speed=mph*.44704,a=launchAngle*Math.PI/180
    const o=hit({club:clubs[0],shot:{v:new Vector3(0,speed*Math.sin(a),-speed*Math.cos(a)),spin:rpm*Math.PI/30}})
    assert.ok(Math.abs(o.carry-carry)<8.5,`${name} carries ${o.carry}`)
    assert.ok(Math.abs(o.peak-height)<3,`${name} peaks at ${o.peak}`)
    assert.ok(Math.abs(o.angle-land)<4,`${name} lands at ${o.angle}`)
  }
})

test('lift levels off with spin and drag rises as the ball slows',()=>{
  let last=0
  for(const s of [.05,.1,.2,.3,.4]){
    const {lift,drag}=air(60,s)
    assert.ok(lift>last&&lift<.36)
    assert.ok(drag>.17&&drag<.34)
    last=lift
  }
  assert.ok(air(60,.4).lift-air(60,.3).lift<.4*(air(60,.2).lift-air(60,.1).lift))
  assert.ok(air(15,.2).drag>1.8*air(60,.2).drag)
})

test('every live club carries its number and peaks near a hundred feet',()=>{
  for(const club of clubs.slice(0,-1)){
    const o=hit({club})
    assert.ok(Math.abs(o.carry-club.yards)<1,`${club.name} carries ${o.carry}`)
    assert.ok(o.peak*3>84&&o.peak*3<116,`${club.name} peaks at ${o.peak*3} feet`)
    assert.ok(o.angle>39&&o.angle<59,`${club.name} lands at ${o.angle}`)
    let shorter=0
    for(const power of [.2,.4,.6,.8,1]){
      const carry=hit({club,power}).carry
      assert.ok(carry>shorter+.06*club.yards,`${club.name} at ${power}`)
      shorter=carry
    }
  }
})

test('a crooked face bends a driver far more than a wedge',()=>{
  const open=[0,6,12].map(i=>hit({club:clubs[i],face:2}))
  const [driver,seven,lob]=open.map(o=>o.side)
  assert.ok(driver>18&&driver<30&&seven>8&&seven<16&&lob>2&&lob<7,[driver,seven,lob].join())
  assert.ok(Math.abs(hit({club:clubs[0],face:-2}).side+driver)<.01)
  // Out to in with a square face starts left and falls right.
  assert.ok(hit({club:clubs[0],path:-2}).side>0&&hit({club:clubs[0],path:2}).side<0)
})

test('a headwind costs more than a tailwind gives',()=>{
  for(const i of [0,4,9]){
    const still=hit({club:clubs[i]}).carry
    const into=still-hit({club:clubs[i]},{wind:[0,4.47]}).carry
    const behind=hit({club:clubs[i]},{wind:[0,-4.47]}).carry-still
    assert.ok(behind>8&&into>behind+2&&into<24,`${clubs[i].name} ${into} ${behind}`)
  }
  // The number the caddie gives picks the club. Into the wind 160 yards
  // take a full 7 iron, and with it an 8 iron has some to spare.
  const pin=new Vector3(0,0,-160*YARD),from=new Vector3()
  for(const [wind,index,start] of [[4.47,6,1],[-4.47,7,.9]]){
    const call=playsLike(from,pin,new Vector3(0,0,wind))/YARD
    let power=start
    for(let i=0;i<8;i++)power*=1+.8*(160/hit({club:clubs[index],power},{wind:[0,wind]}).carry-1)
    assert.ok(power<1.01,`${power}`)
    const still=hit({club:clubs[index],power}).carry
    assert.ok(Math.abs(still-call)<5,`${call} for ${still}`)
  }
})

test('live fairways follow the chosen firmness and forget the turf of the film',()=>{
  const run=(index,ground,course)=>hit({club:clubs[index]},{ground,course}).run
  const [soft,normal,firm]=['soft','normal','firm'].map(ground=>run(0,ground))
  assert.ok(soft>4&&soft<11&&normal>17&&normal<27&&firm>29&&firm<42,[soft,normal,firm].join())
  for(const ground of ['soft','normal','firm']){
    const list=[0,1,2,6,9,12].map(i=>run(i,ground))
    for(let i=1;i<list.length;i++)assert.ok(list[i]<list[i-1],`${ground} ${list}`)
  }
  const filmed={...flat(),fairwayContact:{restitution:.98,floor:.45,knee:4.3,support:1,mark:.03,scuff:.02,friction:.9}}
  assert.equal(run(0,'normal',filmed),normal)
})

test('live chips and pitches check up',()=>{
  const short=(type,power)=>hit({club:clubs[12],type,power},{course:flat('Green')})
  const pitch=short('Pitch',.6),full=short('Pitch',1),chip=short('Chip',.8)
  assert.ok(pitch.carry>27&&pitch.carry<34&&pitch.run<8,`${pitch.carry}+${pitch.run}`)
  assert.ok(full.carry>51&&full.carry<57&&full.run<4,`${full.carry}+${full.run}`)
  assert.ok(chip.carry>8&&chip.carry<12&&chip.run>4&&chip.run<9,`${chip.carry}+${chip.run}`)
})

test('the live caddie keeps every stock tee shot dry',()=>{
  for(const ground of ['normal','firm'])for(let hole=1;hole<=18;hole++){
    const r=new Round(hole,{wind:'course',ground,green:'normal',seed:3})
    assert.notEqual(r.predicted.phase,'penalty',`hole ${hole}, ${ground}`)
    assert.ok(['Fairway','Green','Fringe'].includes(r.predicted.lie),`hole ${hole}, ${ground}: ${r.predicted.lie}`)
  }
})
