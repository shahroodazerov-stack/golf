import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Course } from '../src/game/course.js'
import { FOOT, YARD } from '../src/game/physics.js'
import { Round } from '../src/game/round.js'
import { Replay } from '../src/game/replay.js'
import { cameraPose } from '../src/render/director.js'

function onApproach(course,across,along){
  const n=.844**2+.537**2
  const x=course.pin.x+(.844*across+.537*along)/n
  const z=course.pin.z-(-.537*across+.844*along)/n
  return new Vector3(x,course.height(x,z),z)
}

test('the first green has one long bank and two traps divided by a strip of grass',()=>{
  const c=new Course(1)
  function lie(across,along){
    const p=onApproach(c,across,along)
    return c.surface(p.x,p.z)
  }
  for(const [x,z] of [[-13,-21],[-15,-10],[-12,7],[-10,17],[11,-4],[7,-14]]){
    assert.equal(lie(x,z),'Bunker')
  }
  assert.equal(lie(9,-8.5),'Rough')
  assert.equal(lie(-5,10),'Green')
  assert.equal(lie(-7,-9),'Green')
  assert.equal(lie(.47,-13.98),'Fringe')
  assert.equal(lie(.53,-14.8),'Fairway')
  const lip=onApproach(c,-13.16,-15),floor=onApproach(c,-15,-16)
  assert.ok(lip.y-floor.y>.55&&lip.y-floor.y<.85)
  assert.ok(lip.y>c.pin.y+1.95)
})

test('the right gallery can see over the bank beyond the first green',()=>{
  const c=new Course(1)
  // Eye position at the start of the chip, relative to the cup. At
  // this angle the bank hides the legs of the first row of spectators.
  const eye=onApproach(c,-2.26,-19.33)
  eye.y=c.pin.y+1.143
  for(const [x,z] of [[11.3,22],[12.81,20.47],[15.7,18.45]]){
    const feet=onApproach(c,x,z)
    let obscured=0
    for(let i=1;i<150;i++){
      const t=i/150,p=eye.clone().lerp(feet,t)
      obscured=Math.max(obscured,(c.height(p.x,p.z)-p.y)/t)
    }
    assert.ok(obscured>.45&&obscured<1.4,'bank at '+[x,z])
  }
})

test('the turf between the right traps hides the deep sand from the return putt',()=>{
  const c=new Course(1)
  const eye=onApproach(c,-.53,8.16)
  eye.y=c.pin.y+1.125
  // Trace from just behind the putter to points inside the far wall.
  // All of these rays should pass through the raised strip of grass.
  for(const [x,z] of [[5,-15.5],[8,-17.5],[10,-18.8],[11.5,-17.6],[13,-13.7]]){
    const wall=onApproach(c,x,z)
    assert.equal(c.surface(wall.x,wall.z),'Bunker')
    let clearance=Infinity
    for(let i=1;i<90;i++){
      const p=eye.clone().lerp(wall,i/100)
      if(c.sand(p.x,-p.z)>0)clearance=Math.min(clearance,p.y-c.height(p.x,p.z))
    }
    assert.ok(clearance<-.05,'sand visible at '+[x,z])
  }
})

test('the rise behind the oak tapers into the left bank',()=>{
  const c=new Course(1)
  const oak=onApproach(c,-23,-53),ridge=onApproach(c,-35,-53)
  assert.ok(Math.abs(oak.y-3)<.1)
  assert.ok(Math.abs(ridge.y-5.5)<.15)
  let prev=oak
  for(let i=1;i<=100;i++){
    const p=onApproach(c,-23-i/4,-53)
    assert.ok(Math.abs(p.y-prev.y)<.09)
    prev=p
  }
})

test('the first green falls across the cup and blends into both banks and collars',()=>{
  const c=new Course(1)
  const h=(x,z)=>onApproach(c,x,z).y
  const across=(x,z)=>(h(x+.1,z)-h(x-.1,z))/.2
  // The transverse grid lines on the return putt show a 1.6–2% fall.
  for(const [x,z] of [[0,0],[-.24,3.69]]){
    const slope=across(x,z)
    assert.ok(slope<-.015&&slope>-.021)
  }
  // Compare one-sided grades over a millimetre at each blend boundary.
  function continuous(f,t){
    const left=(f(t)-f(t-.001))*1000,right=(f(t+.001)-f(t))*1000
    assert.ok(Math.abs(left-right)<.001,'change of grade at '+t)
  }
  for(const x of [-10,-5.5,-2,1,5.5,10])continuous(a=>h(a,0),x)
  for(const z of [-9,-4,5,16])continuous(a=>h(-1.5,a),z)
  for(let x=-4;x<=4;x+=.25){
    const p=onApproach(c,x,0)
    assert.ok(c.normal(p.x,p.z).y>.99875,'excess grade at '+x)
  }
})

test('the chip passes left, breaks toward the flag and leaves the filmed par putt',()=>{
  const r=new Round(),replay=new Replay(r)
  function check(frame,x,z){
    replay.seek(frame)
    const p=onApproach(r.course,x,z)
    assert.ok(Math.hypot(r.current.x-p.x,r.current.z-p.z)<.04,'ball at '+frame)
  }
  function counter(first,unit,readings){
    for(const [i,value] of readings.entries()){
      replay.seek(first+15*i)
      assert.equal(Math.round(r.ball.distance/unit),value,'counter at '+replay.frame)
    }
  }
  counter(1875,YARD,[6,11,13,15,16,17,18,19,19,20,20,20,20])
  check(1940,-1.11,.13)
  assert.ok(Math.abs(r.ball.firstBounce*30+1857.25-1892)<.3)
  check(1970,-.84,1.82)
  check(2058,-.235,3.69)
  assert.equal(r.ball.phase,'rest')
  const stop=r.current.clone()
  replay.seek(2273)
  assert.ok(r.origin.distanceTo(stop)<1e-7)
  assert.ok(Math.abs(r.target-12.13)<.03)
  const pin=r.course.pin
  const heading=Math.atan2(pin.x-r.origin.x,r.origin.z-pin.z)
  assert.ok(Math.abs(r.aim-heading-.068)<.002)
  counter(2415,FOOT,[2,5,7,10,12])
  check(2445,-.16,1.42)
  replay.seek(2484.875)
  assert.equal(r.ball.phase,'sink')
  assert.deepEqual(r.scores,[])
  for(const frame of [2485,2599,2600,2485]){
    replay.seek(frame)
    assert.deepEqual(r.scores,[4])
    assert.equal(r.history.length,4)
    assert.equal(r.hole,frame===2600?2:1)
    if(frame===2485)assert.equal(r.ball.phase,'holed')
  }
})

// Follow both tips of the bank and the inner sand edges as the player
// changes aim. The camera pans about the ball, before the wedge swing.
test('the approach survey follows the first three greenside bunker rims',()=>{
  const r=new Round(),replay=new Replay(r),camera=new PerspectiveCamera(36,16/9,.04,3000)
  const rims=[
    [-13.16,-15,80,226,156,219],
    [-8.93,20.03,252,101,297,100],
    [6.78,6.14,403,142,451,144],
    [3.52,-11.5,386,233,450,237]
  ]
  for(const f of [1016,1272]){
    replay.seek(f)
    cameraPose(camera,r)
    for(const [x,z,u,v,a,b] of rims){
      const p=onApproach(r.course,x,z)
      assert.ok(Math.abs(r.course.sand(p.x,-p.z))<.1)
      p.project(camera)
      const [i,j]=f===1016?[u,v]:[a,b]
      assert.ok(Math.hypot(320*(1+p.x)-i,180*(1-p.y)-j)<8,'rim at '+f+' '+[x,z])
    }
  }
})
