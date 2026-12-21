import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { BallFlight, clubs, DT, launch, RADIUS } from '../src/game/physics.js'
import { Course } from '../src/game/course.js'
import { Round } from '../src/game/round.js'
import { Replay, shots } from '../src/game/replay.js'

function impact(lie,down,along,grade=0,spin=275){
  const angle=Math.atan(grade)
  const n=new Vector3(0,Math.cos(angle),Math.sin(angle))
  const tangent=new Vector3(0,Math.sin(angle),-Math.cos(angle))
  const bank={
    surface:()=>lie,
    height:(x,z)=>-grade*z,
    normal:(x,z,out)=>out.copy(n),
    pin:new Vector3(0,0,-400)
  }
  const shot=launch({club:clubs[5]})
  shot.spin=spin
  shot.v.copy(tangent).multiplyScalar(along).addScaledVector(n,-down)
  const ball=new BallFlight(new Vector3(0,RADIUS,0),shot,bank)
  ball.bounce()
  return {ball,up:ball.velocity.dot(n),forward:ball.velocity.dot(tangent)}
}

test('the 6 iron plugs in the twelfth bunker without springing vertically out of the sand',()=>{
  const r=new Round(),replay=new Replay(r)
  replay.seek(25570)
  assert.equal(r.ball.phase,'flight')
  replay.seek(25572)
  const b=r.ball
  assert.equal(b.lie,'Bunker')
  assert.ok(Math.abs(shots[41].contact+30*b.firstBounce-25571)<.5)
  assert.equal(b.bounces,1)
  assert.equal(b.phase,'rest')
  assert.ok(b.position.distanceTo(b.landing)<.001)
  assert.equal(b.spin,0)
  assert.equal(replay.checkpoints[41].predicted.events.filter(e=>e.type==='bounce').length,1)
  replay.seek(25790)
  assert.equal(r.ball.bounces,1)
  assert.equal(r.ball.lie,'Bunker')
  assert.equal(r.ball.phase,'rest')
  replay.seek(26100)
  assert.equal(r.ball.phase,'holed')
})

test('loose sand absorbs a steep strike but allows a fast shallow skip on either bank',()=>{
  for(const grade of [-.35,0,.35]){
    const steep=impact('Bunker',20,15,grade)
    assert.equal(steep.ball.phase,'roll')
    assert.ok(Math.abs(steep.up)<1e-10)
    assert.ok(steep.forward>=0&&steep.forward<.05)
    assert.equal(steep.ball.spin,0)
    const skip=impact('Bunker',6,33,grade)
    const turf=impact('Fairway',6,33,grade)
    assert.equal(skip.ball.phase,'flight')
    assert.ok(skip.up>.14&&skip.up<.5*turf.up)
    assert.ok(skip.forward>0&&skip.forward<turf.forward)
    const drop=impact('Bunker',3,0,grade,1200)
    assert.ok(drop.ball.velocity.length()<1e-10)
    assert.equal(drop.ball.spin,0)
  }
})

test('a one millimetre per second change in descent cannot add a whole hop of rollout',()=>{
  // The old cutoff changed a 5 m/s green release by more than a metre.
  // Cover both sides of the change from skidding to lifting off.
  for(const [lie,start,end] of [
    ['Green',1.33,1.55],['Fairway',1.12,1.33],['Fringe',1.49,1.71],
    ['Light Rough',2.12,2.34],['Path',.16,.31]
  ]){
    let previous,skipped=false,rolled=false
    for(let i=Math.round(start*1000);i<=Math.round(end*1000);i++){
      const {ball}=impact(lie,i/1000,5,0,245)
      if(ball.phase==='flight')skipped=true
      else rolled=true
      while(!ball.done)ball.step()
      if(previous!==undefined)assert.ok(Math.abs(ball.distance-previous)<.015,
        lie+' at '+i+' mm/s changed rollout by '+(ball.distance-previous))
      previous=ball.distance
    }
    assert.ok(skipped&&rolled,lie+' should include both a roll and a skip')
  }
})

test('substep touchdown follows the slope and spends the rest of the tick on the new arc',()=>{
  for(const grade of [-.18,0,.18]){
    const {ball}=impact('Green',11.3,9.7,grade)
    let prior=0
    while(!ball.done){
      ball.step()
      const p=ball.position
      assert.ok(p.y>=ball.course.height(p.x,p.z)+RADIUS-1e-9)
      if(ball.bounces>1)break
      prior=ball.time
    }
    const second=ball.events[1]
    assert.equal(second.type,'bounce')
    assert.ok(second.time>prior&&second.time<prior+DT)
    const p=second.position
    assert.ok(Math.abs(p.y-ball.course.height(p.x,p.z)-RADIUS)<1e-9)
    assert.ok(ball.position.distanceTo(p)>0)
  }
})

test('the opening fairway release, checking wedge and short chip keep their distinct rebound arcs',()=>{
  const r=new Round(),replay=new Replay(r)
  // First impacts estimated from the 30 fps video. Later contacts, peak
  // heights (m) and fractions of retained tangent speed are model fits.
  for(const [i,first,second,height,retained] of [
    [0,704,734,1.23,.31],[1,1516,1533,.39,.05],[2,1892,1901,.11,.49]
  ]){
    replay.seek(shots[i].start)
    const b=new BallFlight(r.origin,r.shot(),r.course)
    let before,after,peak=0
    while(!b.done&&b.bounces<2){
      if(!b.bounces)before=b.velocity.clone()
      b.step()
      if(b.bounces===1){
        const p=b.position
        after??=b.velocity.clone()
        peak=Math.max(peak,p.y-b.course.height(p.x,p.z)-RADIUS)
      }
    }
    const [a,z]=b.events
    const n=b.course.normal(a.position.x,a.position.z,new Vector3())
    const fraction=after.projectOnPlane(n).length()/before.projectOnPlane(n).length()
    assert.ok(Math.abs(fraction-retained)<.02)
    assert.ok(Math.abs(peak-height)<.02)
    assert.ok(Math.abs(shots[i].contact+30*a.time-first)<.6)
    assert.ok(Math.abs(shots[i].contact+30*z.time-second)<.6)
  }
})

test('the live nine iron follows the four contacts measured on the seventeenth green',()=>{
  const r=new Round(17)
  assert.equal(r.club.name,'9 Iron')
  // Keep the normal tee setup. Use the same aim and power as the replay.
  r.aim=-.000298171058
  r.power=.98
  r.predict()
  const b=new BallFlight(r.origin,r.shot(),r.course)
  const peaks=[0,0,0,0]
  while(!b.done){
    b.step()
    const i=b.bounces-1
    if(i<0)continue
    const p=b.position
    peaks[i]=Math.max(peaks[i],p.y-r.course.height(p.x,p.z)-RADIUS)
  }
  const contacts=b.events.filter(e=>e.type==='bounce')
  assert.equal(contacts.length,4)
  assert.equal(b.bounces,4)
  assert.ok(Math.abs(30*(contacts[1].time-contacts[0].time)-33.3)<.25)
  // Removing the pan against fixed landmarks puts the change of
  // direction between 37616 and 37617. Heights use time aloft.
  for(const [i,frame,height] of [[0,37616.13,1.52],[1,37649.43,.212],[2,37662.08,.044],[3,37667.78,0]]){
    assert.ok(Math.abs(37423.5+contacts[i].time*30-frame)<.4)
    assert.ok(Math.abs(peaks[i]-height)<.012)
  }
  assert.equal(b.phase,'holed')
  assert.ok(Math.abs(37423.5+30*b.sinkTime-37683.5)<.5)
  assert.deepEqual(r.predicted.events,b.events)
})

test('a rolling ball follows a gentle slope and releases from a steep crown without another impulse',()=>{
  for(const k of [.16,.45,2.6]){
    // y = -k d² at 3 m/s needs 18 k m/s² of downward acceleration.
    const c={
      surface:()=> 'Fairway',
      height:(x,z)=>-k*z*z,
      normal:(x,z,n)=>n.set(0,1,2*k*z).normalize(),
      pin:new Vector3(0,0,-200)
    }
    const shot=launch({club:clubs[4]})
    const b=new BallFlight(new Vector3(0,RADIUS,0),shot,c)
    b.phase='roll'
    b.bounces=3
    b.velocity.set(0,0,-3)
    for(let i=0;i<16;i++){
      const v=b.velocity.clone()
      b.step()
      if(k<.5){
        assert.equal(b.phase,'roll')
        assert.ok(Math.abs(b.position.y-RADIUS-c.height(0,b.position.z))<1e-10)
        assert.ok(Math.abs(b.spin*RADIUS-b.velocity.length())<1e-10)
      }else{
        assert.equal(b.phase,'flight')
        assert.ok(Math.abs(b.velocity.z-v.z)<.002)
        assert.ok(Math.abs(b.velocity.y-v.y+9.80665*DT)<.001)
        assert.ok(b.rim.dot(b.velocity)<0)
      }
    }
    assert.equal(b.bounces,3)
    assert.equal(b.events.length,0)
  }
})

test('rolling off a fairway lip into a bunker keeps the carry and absorbs speed in sand',()=>{
  // On 18 lower the drive two degrees to roll up to the sand.
  // The original 95% shot now skips directly into this bunker.
  for(const [hole,aim,power,loft=0] of [[2,.115,.875],[4,-.08,.65],[18,.086,.91,-2]]){
    const r=new Round(hole)
    r.loft+=loft
    r.aim+=aim
    const b=new BallFlight(r.origin,r.shot(power),r.course)
    let release,entry,contacts
    while(!b.done){
      const prev=b.phase
      const n=b.bounces
      const speed=b.velocity.length()
      b.step()
      if(prev==='roll'&&b.phase==='flight'){
        assert.equal(b.lie,'Fairway')
        assert.equal(release,undefined)
        release=b.time
        contacts=n
        entry=b.carry
      }
      if(release&&b.bounces!==n){
        assert.equal(b.lie,'Bunker')
        assert.ok(b.time-release>.25)
        assert.ok(b.velocity.length()<.82*speed)
      }
    }
    assert.equal(b.bounces,contacts+1)
    assert.equal(b.carry,entry)
    assert.equal(b.phase,'rest')
    assert.equal(b.spin,0)
  }
})

test('a slower fourth tee shot catches turf before running into the same bunker',()=>{
  const r=new Round(4)
  r.aim-=.08
  const b=new BallFlight(r.origin,r.shot(.625),r.course)
  let release,touch
  while(!b.done){
    const rolling=b.phase==='roll',n=b.bounces
    b.step()
    if(rolling&&b.phase==='flight')release=b.time
    if(release&&b.bounces!==n){
      assert.equal(b.lie,'Fairway')
      touch=b.time-release
    }
  }
  assert.ok(touch>.04&&touch<.15)
  assert.equal(b.phase,'rest')
  assert.equal(b.lie,'Bunker')
  assert.equal(b.spin,0)
})

test('an airborne strike meets the water plane between physics ticks before reaching the seabed',()=>{
  const shot=launch({club:clubs[5]})
  shot.v.set(1,-10,-9)
  const sea=-12
  const c={sea,surface:()=> 'Water',height:()=>sea-2}
  const b=new BallFlight(new Vector3(0,sea+RADIUS+.02,0),shot,c)
  b.step()
  assert.equal(b.phase,'penalty')
  assert.equal(b.bounces,0)
  assert.equal(b.events.length,1)
  const [e]=b.events
  assert.equal(e.type,'splash')
  assert.ok(e.time>0&&e.time<DT)
  assert.equal(e.position.y,sea+RADIUS)
  assert.ok(Math.abs(e.position.z+.018)<.0002)
  assert.ok(e.speed>13)
})

test('the inland tee boxes and the outer sand on 18 stay above the rendered ocean',()=>{
  // A coincident tee and ocean plane can swap draw order at impact.
  for(let hole=1;hole<=18;hole++){
    const c=new Course(hole)
    if(!c.coast&&hole!==11&&hole!==14)continue
    for(let x=-4;x<=4;x+=.5)for(let d=-4;d<=4;d+=.5){
      if(c.teeEdge(x,d)<0)assert.ok(c.height(x,-d)>c.sea+.5,'tee '+hole)
    }
  }
  const c=new Course(18)
  for(let d=322;d<360;d+=.2){
    for(let x=c.center(d)-26;x<c.center(d)-19;x+=.1){
      if(c.surface(x,-d)==='Bunker')assert.ok(c.height(x,-d)>c.sea+.12)
    }
  }
  const x=-62.35,z=-327.6
  const shot=launch({club:clubs[9]})
  shot.v.set(0,-11,0)
  const b=new BallFlight(new Vector3(x,c.height(x,z)+RADIUS+.3,z),shot,c)
  while(!b.done)b.step()
  assert.equal(b.lie,'Bunker')
  assert.equal(b.phase,'rest')
  assert.equal(b.bounces,1)
  assert.ok(b.position.y-RADIUS>c.sea+.15)
})

test('the signed-spin greens slow a glancing skid and let backspin reverse a short check',()=>{
  const up=new Vector3(0,1,0)
  for(const number of [6,17]){
    const course=new Course(number)
    const flat={
      surface:()=> 'Green',height:()=>0,normal:(x,z,n)=>n.copy(up),
      pin:new Vector3(0,0,-400),greenContact:course.greenContact,
      greenResistance:course.greenResistance
    }
    // Artificially extend the green to isolate the transition from
    // sliding to pure roll, with no fringe or change of cut.
    const skid=(down,speed,rim)=>{
      const shot=launch({club:clubs[8]})
      shot.v.set(0,-down,-speed)
      shot.spin=rim
      const b=new BallFlight(new Vector3(0,RADIUS,0),shot,flat)
      b.bounce()
      let furthest=0
      while(!b.done){
        b.step()
        furthest=Math.max(furthest,-b.position.z)
      }
      assert.equal(b.rim,null)
      assert.equal(b.phase,'rest')
      return {travel:-b.position.z,back:furthest+b.position.z}
    }
    let previous
    for(let i=0;i<36;i++){
      const impact=(number===6?523:1170)+i
      const {travel}=skid(impact/1000,18,600)
      assert.ok(travel>10&&travel<55)
      if(previous)assert.ok(Math.abs(travel-previous)<.025)
      previous=travel
    }
    const reversal=number===6?4.165:4.647
    for(const d of [-.001,0,.001])assert.ok(skid(reversal+d,3,600).back>.25)
  }
})
